/**
 * Cron engine — manages scheduled jobs (morning brief, auto-trade scan, performance snapshot).
 *
 * Stores jobs in CronJob table. The /api/cron/tick endpoint is the single entry
 * point that should be called every minute by an external scheduler (or browser
 * polling). It checks which jobs are due and runs them.
 *
 * For Windows deployment: user can set up a Windows Task Scheduler task that
 * calls `curl -X POST http://localhost:3000/api/cron/tick` every minute,
 * OR use the bundled `scripts/cron-tick.bat` script.
 */
import 'server-only'
import { db } from '@/lib/db'
import { logAudit } from '@/lib/risk/engine'
import { generateMorningBrief } from '@/lib/brief/engine'
import { computePerformance } from '@/lib/performance/calculator'
import { runScanCycle } from '@/lib/autoTrade/engine'

export type CronJobKind = 'morning_brief' | 'auto_trade_scan' | 'performance_snapshot' | 'daily_summary'

export type CronJobConfig = {
  name: string
  kind: CronJobKind
  schedule: string // cron expression OR "interval:N" for N minutes
  enabled: boolean
}

export const DEFAULT_CRON_JOBS: CronJobConfig[] = [
  {
    name: 'morning-brief-daily',
    kind: 'morning_brief',
    schedule: '0 7 * * *', // 07:00 every day
    enabled: true,
  },
  {
    name: 'auto-trade-scan-5min',
    kind: 'auto_trade_scan',
    schedule: 'interval:5', // every 5 minutes
    enabled: true,
  },
  {
    name: 'performance-snapshot-daily',
    kind: 'performance_snapshot',
    schedule: '0 22 * * *', // 22:00 every day
    enabled: true,
  },
  {
    name: 'daily-summary',
    kind: 'daily_summary',
    schedule: '0 21 * * *', // 21:00 every day (before Friday close)
    enabled: true,
  },
]

// Initialize default jobs on first call
let initialized = false
async function ensureDefaults() {
  if (initialized) return
  for (const job of DEFAULT_CRON_JOBS) {
    const existing = await db.cronJob.findUnique({ where: { name: job.name } })
    if (!existing) {
      await db.cronJob.create({
        data: {
          name: job.name,
          kind: job.kind,
          schedule: job.schedule,
          enabled: job.enabled,
          nextRunAt: computeNextRun(job.schedule, new Date()),
        },
      })
    }
  }
  initialized = true
}

/**
 * Check if a job is due to run.
 */
function isDue(schedule: string, lastRunAt: Date | null, nextRunAt: Date | null): boolean {
  const now = new Date()
  if (schedule.startsWith('interval:')) {
    const minutes = parseInt(schedule.split(':')[1], 10)
    if (isNaN(minutes) || minutes <= 0) return false
    if (!lastRunAt) return true
    const nextDue = new Date(lastRunAt.getTime() + minutes * 60_000)
    return now >= nextDue
  }
  // Cron expression — for simplicity, only handle the patterns we use:
  // "0 7 * * *" (daily at 7am), "0 21 * * *", "0 22 * * *"
  // For full cron support, we'd use a library. For now, parse manually.
  if (!nextRunAt) return true
  return now >= nextRunAt
}

/**
 * Compute the next run time for a schedule from a given date.
 */
function computeNextRun(schedule: string, from: Date): Date {
  if (schedule.startsWith('interval:')) {
    const minutes = parseInt(schedule.split(':')[1], 10) || 5
    return new Date(from.getTime() + minutes * 60_000)
  }
  // Parse simple cron: "M H * * *" — minute, hour, every day
  const parts = schedule.split(' ')
  if (parts.length >= 2) {
    const minute = parseInt(parts[0], 10)
    const hour = parseInt(parts[1], 10)
    if (!isNaN(minute) && !isNaN(hour)) {
      const next = new Date(from)
      next.setHours(hour, minute, 0, 0)
      if (next <= from) {
        next.setDate(next.getDate() + 1)
      }
      return next
    }
  }
  // Default: 1 hour from now
  return new Date(from.getTime() + 3600_000)
}

export type TickResult = {
  ran: Array<{ name: string; kind: CronJobKind; outcome: string; durationMs: number; error?: string }>
  skipped: Array<{ name: string; reason: string }>
}

/**
 * Process all due cron jobs. Should be called every minute.
 */
export async function runCronTick(): Promise<TickResult> {
  await ensureDefaults()
  const jobs = await db.cronJob.findMany()
  const result: TickResult = { ran: [], skipped: [] }
  for (const job of jobs) {
    if (!job.enabled) {
      result.skipped.push({ name: job.name, reason: 'disabled' })
      continue
    }
    if (!isDue(job.schedule, job.lastRunAt, job.nextRunAt)) {
      result.skipped.push({ name: job.name, reason: 'not due' })
      continue
    }
    const t0 = Date.now()
    let outcome = 'success'
    let error: string | undefined
    try {
      switch (job.kind as CronJobKind) {
        case 'morning_brief': {
          const r = await generateMorningBrief()
          if (!r.ok) {
            outcome = 'error'
            error = r.error
          }
          break
        }
        case 'auto_trade_scan': {
          await runScanCycle()
          break
        }
        case 'performance_snapshot': {
          await computePerformance('daily')
          break
        }
        case 'daily_summary': {
          // Send daily summary via Telegram
          const { sendDailySummary } = await import('@/lib/telegram/notifier')
          const { getAccountInfo, getPositions } = await import('@/lib/mt5/client')
          const { db: dbClient } = await import('@/lib/db')
          const [account, positions] = await Promise.all([getAccountInfo(), getPositions()])
          // Compute today's closed trades
          const startOfDay = new Date()
          startOfDay.setHours(0, 0, 0, 0)
          const todayTrades = await dbClient.trade.findMany({
            where: { status: 'closed', closeTime: { gte: startOfDay } },
          })
          const wins = todayTrades.filter((t) => (t.profit || 0) > 0)
          const pnl = todayTrades.reduce((s, t) => s + (t.profit || 0), 0)
          await sendDailySummary({
            tradesToday: todayTrades.length,
            pnlToday: pnl,
            winRate: todayTrades.length > 0 ? (wins.length / todayTrades.length) * 100 : 0,
            openPositions: positions.length,
            floatingPnl: account.profit,
          })
          break
        }
        default:
          outcome = 'error'
          error = `Unknown job kind: ${job.kind}`
      }
    } catch (err: any) {
      outcome = 'error'
      error = err?.message ?? String(err)
    }
    const durationMs = Date.now() - t0
    await db.cronJob.update({
      where: { id: job.id },
      data: {
        lastRunAt: new Date(),
        nextRunAt: computeNextRun(job.schedule, new Date()),
        lastOutcome: outcome,
        lastError: error,
      },
    })
    result.ran.push({ name: job.name, kind: job.kind as CronJobKind, outcome, durationMs, error })
    await logAudit({
      category: 'system',
      action: `cron.${job.kind}`,
      payloadJson: JSON.stringify({ name: job.name, outcome, durationMs }),
      outcome,
      errorMsg: error,
      durationMs,
    })
  }
  return result
}

export async function listCronJobs() {
  await ensureDefaults()
  return db.cronJob.findMany({ orderBy: { name: 'asc' } })
}

export async function updateCronJob(name: string, patch: { enabled?: boolean; schedule?: string }) {
  await ensureDefaults()
  const update: any = { ...patch }
  if (patch.schedule) {
    update.nextRunAt = computeNextRun(patch.schedule, new Date())
  }
  return db.cronJob.update({
    where: { name },
    data: update,
  })
}
