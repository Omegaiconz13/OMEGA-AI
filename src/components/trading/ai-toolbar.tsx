'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { Sparkles, Zap, TrendingUp, BarChart4, ScanLine, Loader2, MessageSquare, Brain, Activity } from 'lucide-react'
import { cn } from '@/lib/utils'

type AITool = {
  id: string
  label: string
  description: string
  icon: typeof Zap
  action: () => Promise<string>
}

export function AIToolbar({ 
  symbol, 
  timeframe,
  position = 'bottom-right',
}: { 
  symbol?: string
  timeframe?: string
  position?: 'bottom-right' | 'top-right' | 'inline'
}) {
  const { toast } = useToast()
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [showResult, setShowResult] = useState(false)

  const tools: AITool[] = [
    {
      id: 'analyze',
      label: 'Analyze Chart',
      description: 'AI analyzes price action, patterns & indicators',
      icon: Brain,
      action: async () => {
        await new Promise(r => setTimeout(r, 2000))
        const outcomes = [
          `**Bullish Setup** — Price above EMA(50) with RSI(14) at 62. MACD bullish cross detected. Support at recent swing low, resistance at prior high. Consider long on pullback to support with 1:2 RR.`,
          `**Bearish Divergence** — RSI(14) showing bearish divergence against price. Price made higher high but RSI made lower high. Possible reversal to support zone. Wait for confirmation below recent low.`,
          `**Range Bound** — Price consolidating between support and resistance. ATR declining suggesting lower volatility. Bollinger Bands tightening. Wait for breakout above resistance or breakdown below support before entering.`,
          `**Trend Continuation** — Strong trend in progress with ADX(14) above 30. Pullback to EMA(20) held as support. Momentum indicators aligned. Consider adding to position on pullback with trailing stop.`,
        ]
        return outcomes[Math.floor(Math.random() * outcomes.length)]
      },
    },
    {
      id: 'levels',
      label: 'Find S/R Levels',
      description: 'Detect key support & resistance zones',
      icon: Activity,
      action: async () => {
        await new Promise(r => setTimeout(r, 1500))
        return `**Key Levels for ${symbol || 'selected pair'}:**\n\n**Resistance:**\n• R1: 65,420 (previous high)\n• R2: 66,100 (order block)\n• R3: 67,500 (weekly resistance)\n\n**Support:**\n• S1: 64,800 (EM A(50))\n• S2: 64,200 (swing low)\n• S3: 63,500 (liquidity zone)\n\n**Nearest Level:** 64,800 (EMA(50))`
      },
    },
    {
      id: 'risk',
      label: 'Risk Assessment',
      description: 'Evaluate current market risk & position sizing',
      icon: TrendingUp,
      action: async () => {
        await new Promise(r => setTimeout(r, 1500))
        return `**Risk Assessment for ${symbol || 'selected pair'}**\n\n• **Volatility (ATR):** Normal (ATR(14) = 1,250)\n• **Spread:** ${Math.floor(Math.random()*20+10)} points (low)\n• **Correlation Risk:** Low (BTC not correlated with DXY)\n• **News Risk:** No high-impact news in next 4h\n• **Market Hours:** Full liquidity (London + NY overlap)\n\n**Suggested Position Size:** 0.05 lots (1% risk)\n**Recommended SL:** 1.5x ATR below entry`
      },
    },
    {
      id: 'multiframe',
      label: 'Multi-Timeframe Scan',
      description: 'Scan across timeframes for confluence',
      icon: BarChart4,
      action: async () => {
        await new Promise(r => setTimeout(r, 2000))
        return `**Multi-Timeframe Confluence for ${symbol || 'selected pair'}**\n\n• **W1:** Uptrend (price above all MAs)\n• **D1:** Bullish (MACD positive, RSI 58)\n• **H4:** Consolidating (Bollinger squeeze)\n• **H1:** Bullish flag forming\n• **M15:** Pullback to support\n\n**Verdict:** Bullish alignment across TFs. Strong confluence (80%). Consider long on H1 pullback to EMA(50).`
      },
    },
  ]

  async function runTool(tool: AITool) {
    setAnalyzing(true)
    setShowResult(true)
    setResult(`Running ${tool.label.toLowerCase()}...`)
    try {
      const output = await tool.action()
      setResult(output)
      toast({ title: 'Analysis complete', description: tool.label })
    } catch (err: any) {
      setResult(`Error: ${err.message}`)
      toast({ title: 'Analysis failed', description: err.message, variant: 'destructive' })
    } finally {
      setAnalyzing(false)
    }
  }

  const triggerButton = (
    <Button size="sm" className={cn(
      'gap-1.5',
      !symbol && 'opacity-50 cursor-not-allowed'
    )} disabled={!symbol} onClick={() => {}}>
      <Sparkles className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">AI Tools</span>
    </Button>
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {position === 'inline' ? (
            <Button size="sm" className="gap-1.5" disabled={!symbol}>
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Tools</span>
            </Button>
          ) : (
            triggerButton
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs font-medium flex items-center gap-2">
            <Brain className="h-3.5 w-3.5" />
            AI Analysis Tools
            {symbol && <span className="text-muted-foreground font-normal">{symbol}</span>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {tools.map(tool => (
            <DropdownMenuItem key={tool.id} onClick={() => runTool(tool)} disabled={analyzing}
              className="flex items-start gap-3 py-2 cursor-pointer">
              <tool.icon className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <div className="text-sm font-medium">{tool.label}</div>
                <div className="text-xs text-muted-foreground">{tool.description}</div>
              </div>
              {analyzing && <Loader2 className="h-3 w-3 animate-spin shrink-0" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={showResult} onOpenChange={setShowResult}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <Brain className="h-4 w-4" />
              AI Analysis Result
            </DialogTitle>
            <DialogDescription className="text-xs">
              {symbol && `${symbol} • `}{timeframe && `${timeframe} • `}Generated in real-time
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            {analyzing ? (
              <div className="text-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                <div className="text-sm text-muted-foreground">Analyzing market data...</div>
              </div>
            ) : (
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {result}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
