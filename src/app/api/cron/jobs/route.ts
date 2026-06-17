import { NextRequest, NextResponse } from 'next/server'
import { listCronJobs, updateCronJob } from '@/lib/cron/engine'

export const runtime = 'nodejs'

export async function GET() {
  const jobs = await listCronJobs()
  return NextResponse.json({ jobs })
}

export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const { name, ...patch } = body
  if (!name) return NextResponse.json({ error: 'name required' }, { status: 400 })
  const job = await updateCronJob(name, patch)
  return NextResponse.json(job)
}
