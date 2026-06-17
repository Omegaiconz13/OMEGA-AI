'use client'

import { useState } from 'react'
import {
  LayoutDashboard, MessageSquare, ArrowLeftRight, ListOrdered,
  BookOpen, Settings as SettingsIcon, Activity, LineChart, Layers,
  BarChart3, Sunrise,
} from 'lucide-react'
import { Dashboard } from '@/components/trading/dashboard'
import { Chat } from '@/components/trading/chat'
import { Trade } from '@/components/trading/trade'
import { Positions } from '@/components/trading/positions'
import { Journal } from '@/components/trading/journal'
import { Settings } from '@/components/trading/settings'
import { Chart } from '@/components/trading/chart'
import { Strategies } from '@/components/trading/strategies'
import { MorningBrief } from '@/components/trading/morning-brief'
import { Performance } from '@/components/trading/performance'
import { useRealtime } from '@/hooks/use-realtime'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

type Tab = 'dashboard' | 'chart' | 'chat' | 'trade' | 'positions' | 'strategies' | 'performance' | 'brief' | 'journal' | 'settings'

const TABS: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chart', label: 'Chart', icon: LineChart },
  { id: 'chat', label: 'AI Copilot', icon: MessageSquare },
  { id: 'trade', label: 'Trade', icon: ArrowLeftRight },
  { id: 'positions', label: 'Positions', icon: ListOrdered },
  { id: 'strategies', label: 'Strategies', icon: Layers },
  { id: 'performance', label: 'Performance', icon: BarChart3 },
  { id: 'brief', label: 'Morning Brief', icon: Sunrise },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]

function loadInitialTab(): Tab {
  if (typeof localStorage === 'undefined') return 'dashboard'
  const saved = localStorage.getItem('tab') as Tab | null
  return saved && TABS.some((t) => t.id === saved) ? saved : 'dashboard'
}

export default function Home() {
  const [tab, setTab] = useState<Tab>(loadInitialTab)
  const rt = useRealtime([])

  function setTabAndSave(t: Tab) {
    setTab(t)
    if (typeof localStorage !== 'undefined') localStorage.setItem('tab', t)
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container mx-auto max-w-7xl px-3 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                <Activity className="h-4 w-4 text-primary-foreground" />
              </div>
              <div>
                <div className="text-sm font-semibold leading-tight">AI Trading Copilot</div>
                <div className="text-[10px] text-muted-foreground leading-tight">
                  Phase 1 • MT5 + Z.ai
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {rt.account && (
                <Badge variant={rt.account.isDemo ? 'secondary' : 'destructive'} className="text-xs">
                  {rt.account.isDemo ? 'DEMO' : 'LIVE'}
                </Badge>
              )}
              <Badge
                variant="outline"
                className={cn(
                  'text-xs',
                  rt.connected ? 'text-emerald-600 border-emerald-600' : 'text-muted-foreground'
                )}
              >
                <span className={cn(
                  'inline-block h-1.5 w-1.5 rounded-full mr-1.5',
                  rt.connected ? 'bg-emerald-600 animate-pulse' : 'bg-muted-foreground'
                )} />
                {rt.connected ? 'live' : 'offline'}
              </Badge>
              {rt.killSwitchActive && (
                <Badge variant="destructive" className="text-xs">KILL</Badge>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tab navigation */}
      <nav className="border-b bg-background sticky top-14 z-40">
        <div className="container mx-auto max-w-7xl px-1 sm:px-6">
          <div className="flex overflow-x-auto no-scrollbar">
            {TABS.map((t) => {
              const Icon = t.icon
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setTabAndSave(t.id)}
                  className={cn(
                    'flex items-center gap-2 px-3 sm:px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                    active
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.label}</span>
                  {t.id === 'positions' && rt.positions.length > 0 && (
                    <Badge variant="secondary" className="ml-1 text-[10px] py-0 h-4 min-w-4 justify-center">
                      {rt.positions.length}
                    </Badge>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      {/* Main content */}
      <main className="flex-1 container mx-auto max-w-7xl px-3 sm:px-6 py-4 pb-20 sm:pb-4">
        {tab === 'dashboard' && <Dashboard onNavigate={(t) => setTabAndSave(t as Tab)} />}
        {tab === 'chart' && <Chart />}
        {tab === 'chat' && <Chat />}
        {tab === 'trade' && <Trade />}
        {tab === 'positions' && <Positions />}
        {tab === 'strategies' && <Strategies />}
        {tab === 'performance' && <Performance />}
        {tab === 'brief' && <MorningBrief />}
        {tab === 'journal' && <Journal />}
        {tab === 'settings' && <Settings />}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t bg-background">
        <div className="container mx-auto max-w-7xl px-3 sm:px-6 py-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground gap-2 flex-wrap">
            <div className="flex items-center gap-3">
              <span>
                {rt.sidecarMode === 'sidecar' && 'Connected to MT5 sidecar'}
                {rt.sidecarMode === 'mock' && 'Demo mode (no sidecar running)'}
                {(rt.sidecarMode === 'unknown' || rt.sidecarMode === 'error') && 'Checking sidecar…'}
              </span>
              {rt.account && (
                <span className="hidden sm:inline">
                  Equity: <span className="font-mono">{rt.account.equity.toFixed(2)} {rt.account.currency}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span>Phase 1 — MVP Copilot</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setTabAndSave('settings')}
              >
                Configure →
              </Button>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile bottom navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 border-t bg-background z-50 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-6">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTabAndSave(t.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
                {t.label.split(' ')[0]}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
