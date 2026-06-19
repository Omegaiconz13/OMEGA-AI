'use client'

import { useState, useEffect } from 'react'
import {
  LayoutDashboard, MessageSquare, ArrowLeftRight, ListOrdered,
  BookOpen, Settings as SettingsIcon, Activity, LineChart, Layers,
  BarChart3, Menu, X, Cpu, ScanLine, Newspaper,
  Shield, PiggyBank, PieChart, Brain, FlaskConical,
} from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { Dashboard } from '@/components/trading/dashboard'
import { Chat } from '@/components/trading/chat'
import { Trade } from '@/components/trading/trade'
import { Positions } from '@/components/trading/positions'
import { Journal } from '@/components/trading/journal'
import { Settings } from '@/components/trading/settings'
import { Chart } from '@/components/trading/chart'
import { Strategies } from '@/components/trading/strategies'
import { Performance } from '@/components/trading/performance'
import { EAs } from '@/components/trading/eas'
import { ChartVision } from '@/components/trading/chart-vision'
import { AIToolbar } from '@/components/trading/ai-toolbar'
import { NewsFundamentals } from '@/components/trading/news-fundamentals'
import { RiskDashboard } from '@/components/trading/risk-dashboard'
import { PaperTrading } from '@/components/trading/paper-trading'
import { PortfolioOptimizer } from '@/components/trading/portfolio-optimizer'
import { TradeJournal as TradeJournalComponent } from '@/components/trading/trade-journal'
import { CustomStrategies } from '@/components/trading/custom-strategies'
import { useRealtime } from '@/hooks/use-realtime'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

type Tab = 'dashboard' | 'chart' | 'chat' | 'trade' | 'positions' | 'strategies' | 'performance' | 'journal' | 'eas' | 'vision' | 'news' | 'risk' | 'paper' | 'portfolio' | 'trade-journal' | 'backtest' | 'custom-strategies' | 'settings'

const TABS: { id: Tab; label: string; icon: typeof LayoutDashboard; group?: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { id: 'chart', label: 'Chart', icon: LineChart, group: 'Overview' },
  { id: 'chat', label: 'OMEGA AI', icon: MessageSquare, group: 'Overview' },
  { id: 'trade', label: 'Trade', icon: ArrowLeftRight, group: 'Trading' },
  { id: 'positions', label: 'Positions', icon: ListOrdered, group: 'Trading' },
  { id: 'eas', label: 'Trade Templates', icon: Cpu, group: 'Trading' },
  { id: 'strategies', label: 'Strategies', icon: Layers, group: 'Trading' },
  { id: 'news', label: 'News & Fundamentals', icon: Newspaper, group: 'Insights' },
  { id: 'vision', label: 'Chart Vision', icon: ScanLine, group: 'Insights' },
  { id: 'performance', label: 'Performance', icon: BarChart3, group: 'Insights' },
  { id: 'journal', label: 'Journal', icon: BookOpen, group: 'Insights' },
  { id: 'risk', label: 'Risk Dashboard', icon: Shield, group: 'Insights' },
  { id: 'paper', label: 'Paper Trading', icon: PiggyBank, group: 'Trading' },
  { id: 'portfolio', label: 'Portfolio Optimizer', icon: PieChart, group: 'Insights' },
  { id: 'trade-journal', label: 'Trade Journal', icon: Brain, group: 'Insights' },
  { id: 'backtest', label: 'Backtest', icon: FlaskConical, group: 'Trading' },
  { id: 'custom-strategies', label: 'My Library', icon: BookOpen, group: 'Trading' },
  { id: 'settings', label: 'Settings', icon: SettingsIcon, group: 'System' },
]

// Group tabs for sidebar sections
const TAB_GROUPS = ['Overview', 'Trading', 'Insights', 'System'] as const

export default function Home() {
  const [tab, setTab] = useState<Tab>('dashboard')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const rt = useRealtime([])

  // Restore tab from localStorage after mount to avoid hydration mismatch
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('tab') as Tab | null
      if (saved && TABS.some((t) => t.id === saved)) {
        setTab(saved)
      }
    }
    setMounted(true)
  }, [])

  function setTabAndSave(t: Tab) {
    setTab(t)
    setMobileOpen(false)
    if (typeof localStorage !== 'undefined') localStorage.setItem('tab', t)
  }

  // Don't render content until mounted to avoid hydration mismatch
  if (!mounted) {
    return (
      <div className="min-h-screen flex bg-background items-center justify-center">
        <div className="text-muted-foreground text-sm">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 lg:z-auto',
          'w-64 h-screen lg:h-screen',
          'bg-background border-r',
          'flex flex-col',
          'transform transition-transform duration-200 ease-in-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo header */}
        <div className="h-14 flex items-center justify-between px-4 border-b shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight truncate">OMEGA AI</div>
              <div className="text-[10px] text-muted-foreground leading-tight">AI-Powered Trading Platform</div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <ThemeToggle />
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden text-muted-foreground hover:text-foreground p-1"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 no-scrollbar">
          {TAB_GROUPS.map((group) => {
            const groupTabs = TABS.filter((t) => t.group === group)
            if (groupTabs.length === 0) return null
            return (
              <div key={group} className="mb-3">
                <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {groupTabs.map((t) => {
                    const Icon = t.icon
                    const active = tab === t.id
                    return (
                      <button
                        key={t.id}
                        onClick={() => setTabAndSave(t.id)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors',
                          'hover:bg-muted/60',
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left truncate">{t.label}</span>
                        {t.id === 'positions' && rt.positions.length > 0 && (
                          <Badge variant="secondary" className="text-[10px] py-0 h-4 min-w-4 justify-center">
                            {rt.positions.length}
                          </Badge>
                        )}
                        {active && <div className="h-1 w-1 rounded-full bg-primary" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        {/* Status footer in sidebar */}
        <div className="border-t p-3 space-y-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {rt.account && rt.sidecarOnline && (
              <Badge variant={rt.account.isDemo ? 'secondary' : 'destructive'} className="text-[10px] py-0">
                {rt.account.isDemo ? 'DEMO' : 'LIVE'}
              </Badge>
            )}
            <Badge
              variant="outline"
              className={cn(
                'text-[10px] py-0',
                rt.sidecarOnline ? 'text-emerald-600 border-emerald-600' : 'text-amber-600 border-amber-600'
              )}
            >
              <span className={cn(
                'inline-block h-1.5 w-1.5 rounded-full mr-1',
                rt.sidecarOnline ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
              )} />
              {rt.sidecarOnline ? 'live' : 'offline'}
            </Badge>
            {rt.killSwitchActive && (
              <Badge variant="destructive" className="text-[10px] py-0">KILL</Badge>
            )}
          </div>
          {rt.account && rt.sidecarOnline && (
            <div className="text-[10px] text-muted-foreground">
              Equity: <span className="font-mono text-foreground">{rt.account.equity?.toFixed(2) ?? '—'} {rt.account.currency || ''}</span>
            </div>
          )}
          <div className={cn('text-[10px]', rt.sidecarOnline ? 'text-muted-foreground' : 'text-amber-600')}>
            {rt.sidecarOnline
              ? `✓ MT5 connected (${rt.account?.server || ''})`
              : '⚠ MT5 not connected'}
          </div>
          {!rt.sidecarOnline && (
            <Button
              size="sm"
              variant="outline"
              className="w-full h-7 text-xs"
              onClick={() => setTabAndSave('settings')}
            >
              Connect to MT5 →
            </Button>
          )}
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact top bar — mobile menu + page title */}
        <header className="h-14 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-30 flex items-center px-3 sm:px-6 gap-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="lg:hidden text-muted-foreground hover:text-foreground p-1 -ml-1"
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">
              {TABS.find((t) => t.id === tab)?.label}
            </div>
          </div>
          {/* Theme toggle visible on mobile (desktop has it in sidebar) */}
          <div className="lg:hidden">
            <ThemeToggle />
          </div>
          {/* Status badges also in top bar for mobile visibility */}
          <div className="flex items-center gap-1.5 lg:hidden">
            {rt.account && (
              <Badge variant={rt.account.isDemo ? 'secondary' : 'destructive'} className="text-[10px] py-0">
                {rt.account.isDemo ? 'DEMO' : 'LIVE'}
              </Badge>
            )}
            {rt.killSwitchActive && (
              <Badge variant="destructive" className="text-[10px] py-0">KILL</Badge>
            )}
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 p-3 sm:p-6 pb-20 lg:pb-6 overflow-x-hidden">
          <div className="max-w-7xl mx-auto">
            {/* AI Toolbar visible on trading tabs */}
            {['chart', 'trade', 'positions', 'strategies', 'eas'].includes(tab) && (
              <div className="flex justify-end mb-3">
                <AIToolbar symbol="BTCUSDm" timeframe="H1" position="inline" />
              </div>
            )}
            {tab === 'dashboard' && <Dashboard onNavigate={(t) => setTabAndSave(t as Tab)} />}
            {tab === 'chart' && <Chart />}
            {tab === 'chat' && <Chat />}
            {tab === 'trade' && <Trade />}
            {tab === 'positions' && <Positions />}
            {tab === 'eas' && <EAs />}
            {tab === 'strategies' && <Strategies />}
            {tab === 'news' && <NewsFundamentals />}
            {tab === 'vision' && <ChartVision />}
            {tab === 'performance' && <Performance />}
            {tab === 'journal' && <Journal />}
            {tab === 'backtest' && <Strategies />}
            {tab === 'custom-strategies' && <CustomStrategies />}
            {tab === 'risk' && <RiskDashboard />}
            {tab === 'paper' && <PaperTrading />}
            {tab === 'portfolio' && <PortfolioOptimizer />}
            {tab === 'trade-journal' && <TradeJournalComponent />}
            {tab === 'settings' && <Settings />}
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t bg-background mt-auto">
          <div className="px-3 sm:px-6 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground gap-2 flex-wrap max-w-7xl mx-auto">
              <div className="flex items-center gap-3">
                <span>OMEGA AI — AI-Powered Trading Platform</span>
              </div>
              <div className="flex items-center gap-2">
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
      </div>
    </div>
  )
}
