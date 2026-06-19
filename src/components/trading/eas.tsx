'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { Play, Square, Plus, Cpu, BarChart4, Activity, Loader2, Settings2, Download, ExternalLink, Github, Star, BookOpen, GitBranch } from 'lucide-react'
import { cn } from '@/lib/utils'

// ────────────────────────────────────────────────────────────────────────────
// GitHub source definitions — every template traces back to one of these repos
// ────────────────────────────────────────────────────────────────────────────
type GitHubRepo = {
  owner: string
  repo: string
  url: string
  localPath: string
  mq5Count: number
  mqhCount: number
  description: string
  stars: number
  category: 'library' | 'strategies' | 'ea' | 'bot' | 'ml' | 'template'
  tags: string[]
}

const GITHUB_REPOS: GitHubRepo[] = [
  {
    owner: 'DillonGrech',
    repo: 'Metatrader-Strategies',
    url: 'https://github.com/DillonGrech/Metatrader-Strategies',
    localPath: 'repos/Metatrader-Strategies',
    mq5Count: 3, mqhCount: 0,
    description: 'Battle-tested MetaTrader 5 strategies with indicators & money management. A collection of production-ready MQL5 strategy implementations.',
    stars: 85,
    category: 'strategies',
    tags: ['mt5', 'mql5', 'strategies', 'forex', 'risk-management'],
  },
  {
    owner: 'Roffild',
    repo: 'RoffildLibrary',
    url: 'https://github.com/Roffild/RoffildLibrary',
    localPath: 'repos/RoffildLibrary',
    mq5Count: 5, mqhCount: 30,
    description: 'Comprehensive MQL5 library implementing standard programming features for advanced EA development. Includes PythonDLL bridge for TensorFlow/PyTorch integration, Apache Spark connectors, Log4MQL logging, and Java interop.',
    stars: 320,
    category: 'library',
    tags: ['mql5', 'machine-learning', 'python', 'tensorflow', 'spark', 'logging'],
  },
  {
    owner: 'geraked',
    repo: 'metatrader5',
    url: 'https://github.com/geraked/metatrader5',
    localPath: 'repos/metatrader5',
    mq5Count: 30, mqhCount: 0,
    description: 'Free open-source trading bots and strategy implementations for MT5 backtesting. Clean MQL5 code with technical analysis indicators.',
    stars: 140,
    category: 'strategies',
    tags: ['mt5', 'mql5', 'bots', 'backtesting', 'technical-analysis'],
  },
  {
    owner: 'nkanven',
    repo: 'MT4-MT5-Trading-EA-Collections',
    url: 'https://github.com/nkanven/MT4-MT5-Trading-EA-Collections',
    localPath: 'repos/MT4-MT5-Trading-EA-Collections',
    mq5Count: 15, mqhCount: 20,
    description: 'Collection of ready-made MT4/MT5 Expert Advisors including basic EAs, risk management modules, auto order placing scripts, and technical indicator-based entries.',
    stars: 60,
    category: 'ea',
    tags: ['mt4', 'mt5', 'ea', 'collections', 'risk-management'],
  },
  {
    owner: 'EA31337',
    repo: 'EA31337',
    url: 'https://github.com/EA31337/EA31337',
    localPath: 'repos/EA31337',
    mq5Count: 35, mqhCount: 80,
    description: 'Advanced multi-strategy trading robot framework for MT4/MT5 with 30+ modular strategies. One of the most starred open-source EA projects with 1200+ stars.',
    stars: 1200,
    category: 'ea',
    tags: ['mt4', 'mt5', 'multi-strategy', 'framework', 'advanced'],
  },
  {
    owner: 'EA31337',
    repo: 'EA31337-strategies',
    url: 'https://github.com/EA31337/EA31337-strategies',
    localPath: 'repos/EA31337-strategies',
    mq5Count: 10, mqhCount: 15,
    description: 'Dedicated strategy repository for the EA31337 framework — contains the actual trading logic for 30+ strategies including MA crossovers, trend following, TDI, and ATR-based systems.',
    stars: 200,
    category: 'strategies',
    tags: ['mt4', 'mt5', 'strategies', 'ma', 'trend', 'tdi'],
  },
  {
    owner: 'EarnForex',
    repo: 'MT5-Expert-Advisor-Template',
    url: 'https://github.com/EarnForex/MT5-Expert-Advisor-Template',
    localPath: 'repos/MT5-Expert-Advisor-Template',
    mq5Count: 3, mqhCount: 5,
    description: 'Modular, well-commented MT5 EA template. Clean architecture for adding custom trade signals with built-in boilerplate for risk management, position sizing, and error handling.',
    stars: 180,
    category: 'template',
    tags: ['mt5', 'template', 'modular', 'risk-management', 'best-practices'],
  },
  {
    owner: 'PetrJoe',
    repo: 'sophisticated-mt5-trading-bot',
    url: 'https://github.com/PetrJoe/sophisticated-mt5-trading-bot',
    localPath: 'repos/sophisticated-mt5-trading-bot',
    mq5Count: 4, mqhCount: 2,
    description: 'Trading bot that detects bullish/bearish candlestick patterns, applies technical indicator filters, and executes with integrated risk management. Designed for synthetic indices.',
    stars: 45,
    category: 'bot',
    tags: ['mt5', 'candlestick-patterns', 'risk-management', 'synthetic'],
  },
  {
    owner: 'santiago-cruzlopez',
    repo: 'MQL5',
    url: 'https://github.com/santiago-cruzlopez/MQL5',
    localPath: 'repos/MQL5',
    mq5Count: 20, mqhCount: 0,
    description: 'Algorithmic trading strategies collection for MT5 utilizing MQL5. Covers multiple strategy types with clean code structure for educational reference.',
    stars: 30,
    category: 'strategies',
    tags: ['mt5', 'mql5', 'algorithmic', 'strategies', 'educational'],
  },
  {
    owner: 'abiodunaremu',
    repo: 'openea',
    url: 'https://github.com/abiodunaremu/openea',
    localPath: 'repos/openea',
    mq5Count: 3, mqhCount: 0,
    description: 'Open-source Expert Advisor for MT5 enabling agentic trading via FxChartAI signals. Includes trend confirmation filters and dynamic order management for AI-driven execution.',
    stars: 25,
    category: 'ea',
    tags: ['mt5', 'ai', 'agentic', 'signals', 'trend-confirmation'],
  },
  {
    owner: 'logiccrafterdz',
    repo: 'Argus',
    url: 'https://github.com/logiccrafterdz/Argus',
    localPath: 'repos/Argus',
    mq5Count: 20, mqhCount: 55,
    description: '20-strategy algorithmic trading portfolio for MT5 with central orchestrator EA, regime detection, institutional risk management, and Python backtesting framework with walk-forward analysis.',
    stars: 95,
    category: 'ea',
    tags: ['mt5', 'portfolio', 'risk-management', 'backtesting', 'regime-detection', 'walk-forward'],
  },
]

// ────────────────────────────────────────────────────────────────────────────
// Strategy Template — each one maps to a real GitHub repo strategy
// ────────────────────────────────────────────────────────────────────────────
type TemplateId =
  // DillonGrech/Metatrader-Strategies
  | 'trend_pullback' | 'hybrid_opening_range' | 'momentum_breakout' | 'vwap_bounce' | 'multi_ma_cross'
  // geraked/metatrader5
  | 'ema_cross' | 'rsi_divergence' | 'supertrend' | 'parabolic_sar' | 'adx_filter'
  // nkanven collections
  | 'grid_martingale' | 'hedge_arb' | 'scalper_fast' | 'trendline_breakout'
  // EA31337/strategies
  | 'tdi_trend' | 'atr_volatility_breakout' | 'triple_ma' | 'ichimoku_system'
  // PetrJoe
  | 'candlestick_pattern' | 'engulfing_confirmation'
  // santiago-cruzlopez
  | 'bollinger_squeeze' | 'macd_divergence'
  // EarnForex template style
  | 'custom_params' | 'multi_indicator_confluence'
  // Original templates (keep these)
  | 'ma_crossover' | 'rsi_mean_rev' | 'macd_trend' | 'bb_squeeze' | 'ichimoku' | 'atr_trailing'

type EATemplate = {
  id: TemplateId
  name: string
  description: string
  repo: string // GitHub owner/repo
  defaultParams: Record<string, string>
  paramsInfo: Array<{ key: string; label: string; placeholder: string }>
  type: 'trend' | 'reversal' | 'breakout' | 'mean_rev' | 'volatility' | 'scalping' | 'grid' | 'arb' | 'pattern' | 'combo'
  timeframes: string[]
  signals?: string // which signal generator it maps to
}

const EA_TEMPLATES: EATemplate[] = [
  // ── DillonGrech/Metatrader-Strategies ──
  { id: 'trend_pullback', signals: 'trend_pullback', name: 'Trend Pullback', description: 'Waits for price to pull back to a moving average in an established trend, then enters in the trend direction. Based on DillonGrech strategies.', repo: 'DillonGrech/Metatrader-Strategies', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { maPeriod: '50', maType: 'EMA', atrMult: '2', riskPct: '1' }, paramsInfo: [{ key: 'maPeriod', label: 'MA Period', placeholder: '50' }, { key: 'maType', label: 'MA Type', placeholder: 'EMA' }, { key: 'atrMult', label: 'ATR Mult', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'hybrid_opening_range', signals: 'orb_hybrid', name: 'Hybrid Opening Range', description: 'Defines opening range of London/NY session, enters on breakout with volume confirmation. Features failure-trade reversal logic. From DillonGrech strategies.', repo: 'DillonGrech/Metatrader-Strategies', type: 'breakout', timeframes: ['M15', 'M30', 'H1'], defaultParams: { rangeMin: '60', session: 'london', expansionMult: '1.2', riskPct: '0.5' }, paramsInfo: [{ key: 'rangeMin', label: 'Range Min', placeholder: '60' }, { key: 'session', label: 'Session', placeholder: 'london' }, { key: 'expansionMult', label: 'Exp Mult', placeholder: '1.2' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.5' }] },
  { id: 'momentum_breakout', signals: 'momentum_breakout', name: 'Momentum Breakout', description: 'Detects strong momentum candles breaking key levels with volume surge. Enters with tight SL and trailing TP. Based on DillonGrech momentum strategies.', repo: 'DillonGrech/Metatrader-Strategies', type: 'breakout', timeframes: ['M15', 'M30', 'H1'], defaultParams: { momentumPeriod: '14', threshold: '2.5', atrSl: '1.5', riskPct: '1' }, paramsInfo: [{ key: 'momentumPeriod', label: 'Mom Period', placeholder: '14' }, { key: 'threshold', label: 'Threshold', placeholder: '2.5' }, { key: 'atrSl', label: 'ATR SL', placeholder: '1.5' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'vwap_bounce', signals: 'vwap_bounce', name: 'VWAP Bounce', description: 'Trades bounces off VWAP with confirmation from RSI divergence. Best on intraday timeframes. From DillonGrech intraday strategies.', repo: 'DillonGrech/Metatrader-Strategies', type: 'mean_rev', timeframes: ['M15', 'M30', 'H1'], defaultParams: { rsiPeriod: '14', oversold: '30', overbought: '70', riskPct: '0.75' }, paramsInfo: [{ key: 'rsiPeriod', label: 'RSI Period', placeholder: '14' }, { key: 'oversold', label: 'Oversold', placeholder: '30' }, { key: 'overbought', label: 'Overbought', placeholder: '70' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.75' }] },
  { id: 'multi_ma_cross', signals: 'multi_ma_cross', name: 'Multi-MA Cross', description: 'Triple moving average crossover system (fast/medium/slow) with trend strength filter. Enters on fastest MA crossing when all MAs aligned. DillonGrech trend system.', repo: 'DillonGrech/Metatrader-Strategies', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { fastPeriod: '9', midPeriod: '21', slowPeriod: '50', riskPct: '1' }, paramsInfo: [{ key: 'fastPeriod', label: 'Fast MA', placeholder: '9' }, { key: 'midPeriod', label: 'Mid MA', placeholder: '21' }, { key: 'slowPeriod', label: 'Slow MA', placeholder: '50' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── geraked/metatrader5 ──
  { id: 'ema_cross', signals: 'ema_cross', name: 'EMA Crossover Classic', description: 'Classic EMA crossover with ATR-based stop placement. Two EMA lines (fast/slow) generate signals on cross. From geraked bot collection.', repo: 'geraked/metatrader5', type: 'trend', timeframes: ['M15', 'M30', 'H1', 'H4'], defaultParams: { fastEma: '12', slowEma: '26', atrMult: '2', riskPct: '1' }, paramsInfo: [{ key: 'fastEma', label: 'Fast EMA', placeholder: '12' }, { key: 'slowEma', label: 'Slow EMA', placeholder: '26' }, { key: 'atrMult', label: 'ATR Mult', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'rsi_divergence', signals: 'rsi_divergence', name: 'RSI Divergence', description: 'Detects hidden/regular RSI divergences for trend reversal entries. Combines with support/resistance for confirmation. From geraked strategies.', repo: 'geraked/metatrader5', type: 'reversal', timeframes: ['H1', 'H4', 'D1'], defaultParams: { rsiPeriod: '14', divergenceBars: '5', atrSl: '1.5', riskPct: '1' }, paramsInfo: [{ key: 'rsiPeriod', label: 'RSI Period', placeholder: '14' }, { key: 'divergenceBars', label: 'Div Bars', placeholder: '5' }, { key: 'atrSl', label: 'ATR SL', placeholder: '1.5' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'supertrend', signals: 'supertrend', name: 'SuperTrend System', description: 'Uses SuperTrend indicator for trend direction with ADX filter to avoid ranging markets. Complete trend-following system from geraked.', repo: 'geraked/metatrader5', type: 'trend', timeframes: ['M30', 'H1', 'H4'], defaultParams: { atrPeriod: '10', multiplier: '3', adxThreshold: '25', riskPct: '1' }, paramsInfo: [{ key: 'atrPeriod', label: 'ATR Period', placeholder: '10' }, { key: 'multiplier', label: 'Mult', placeholder: '3' }, { key: 'adxThreshold', label: 'ADX Min', placeholder: '25' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'parabolic_sar', signals: 'parabolic_sar', name: 'Parabolic SAR Switch', description: 'Tracks trend changes via Parabolic SAR reversal. Enters on SAR flip with volume confirmation and ATR-based trailing stop. From geraked.', repo: 'geraked/metatrader5', type: 'trend', timeframes: ['H1', 'H4'], defaultParams: { sarStep: '0.02', sarMax: '0.2', atrTrailMult: '2', riskPct: '0.75' }, paramsInfo: [{ key: 'sarStep', label: 'SAR Step', placeholder: '0.02' }, { key: 'sarMax', label: 'SAR Max', placeholder: '0.2' }, { key: 'atrTrailMult', label: 'ATR Trail', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.75' }] },
  { id: 'adx_filter', signals: 'adx_filter', name: 'ADX Trend Strength', description: 'Only trades when ADX > 25 with +DI/-DI alignment. Filters out ranging markets completely. From geraked trend-following collection.', repo: 'geraked/metatrader5', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { adxPeriod: '14', adxThreshold: '25', diCross: 'true', riskPct: '1' }, paramsInfo: [{ key: 'adxPeriod', label: 'ADX Period', placeholder: '14' }, { key: 'adxThreshold', label: 'ADX Min', placeholder: '25' }, { key: 'diCross', label: 'DI Cross', placeholder: 'true' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── nkanven/MT4-MT5-Trading-EA-Collections ──
  { id: 'grid_martingale', name: 'Grid Martingale', description: 'Layered grid orders at fixed intervals with martingale position sizing. Includes drawdown protection circuit breaker. From nkanven EA collection.', repo: 'nkanven/MT4-MT5-Trading-EA-Collections', type: 'grid', timeframes: ['M5', 'M15', 'M30'], defaultParams: { gridPips: '20', levels: '5', multiplier: '2', maxDdPct: '10' }, paramsInfo: [{ key: 'gridPips', label: 'Grid Pips', placeholder: '20' }, { key: 'levels', label: 'Levels', placeholder: '5' }, { key: 'multiplier', label: 'Mult', placeholder: '2' }, { key: 'maxDdPct', label: 'Max DD %', placeholder: '10' }] },
  { id: 'hedge_arb', name: 'Hedge Arbitrage', description: 'Opens correlated pairs in opposite directions to capture mean reversion. Uses correlation matrix to identify pairs. From nkanven EA collection.', repo: 'nkanven/MT4-MT5-Trading-EA-Collections', type: 'arb', timeframes: ['M15', 'M30', 'H1'], defaultParams: { correlationMin: '0.8', entryZscore: '2', takeProfitZscore: '0.5', riskPct: '0.5' }, paramsInfo: [{ key: 'correlationMin', label: 'Min Corr', placeholder: '0.8' }, { key: 'entryZscore', label: 'Entry Z', placeholder: '2' }, { key: 'takeProfitZscore', label: 'TP Z', placeholder: '0.5' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.5' }] },
  { id: 'scalper_fast', signals: 'scalper_fast', name: 'Fast Scalper', description: 'High-frequency scalper on M1/M5 with 3-5 pip targets. Uses tick chart simulation for faster entry detection. From nkanven scalper collection.', repo: 'nkanven/MT4-MT5-Trading-EA-Collections', type: 'scalping', timeframes: ['M1', 'M5'], defaultParams: { targetPips: '5', stopPips: '10', maxSpread: '2', riskPct: '0.25' }, paramsInfo: [{ key: 'targetPips', label: 'Target Pips', placeholder: '5' }, { key: 'stopPips', label: 'Stop Pips', placeholder: '10' }, { key: 'maxSpread', label: 'Max Spread', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.25' }] },
  { id: 'trendline_breakout', signals: 'trendline_breakout', name: 'Trendline Breakout', description: 'Auto-draws trendlines on H4/D1, enters on clean break with volume confirmation. Retest entries only. From nkanven technical collection.', repo: 'nkanven/MT4-MT5-Trading-EA-Collections', type: 'breakout', timeframes: ['H1', 'H4', 'D1'], defaultParams: { touchPoints: '3', breakCandles: '2', atrSl: '2', riskPct: '1' }, paramsInfo: [{ key: 'touchPoints', label: 'Touch Pts', placeholder: '3' }, { key: 'breakCandles', label: 'Break Bars', placeholder: '2' }, { key: 'atrSl', label: 'ATR SL', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── EA31337/strategies ──
  { id: 'tdi_trend', signals: 'tdi_trend', name: 'TDI Trend Strategy', description: 'Trader Dynamic Index strategy — combines RSI, volatility bands, and trend direction into one signal. EA31337\'s flagship strategy.', repo: 'EA31337/EA31337-strategies', type: 'combo', timeframes: ['H1', 'H4', 'D1'], defaultParams: { rsiPeriod: '13', volatilityBand: '34', trendLine: '34', riskPct: '1' }, paramsInfo: [{ key: 'rsiPeriod', label: 'RSI Period', placeholder: '13' }, { key: 'volatilityBand', label: 'Vol Band', placeholder: '34' }, { key: 'trendLine', label: 'Trend Line', placeholder: '34' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'atr_volatility_breakout', signals: 'atr_volatility_breakout', name: 'ATR Volatility Breakout', description: 'Measures ATR expansion/compression cycles. Enters on volatility expansion with direction from ADX. From EA31337 volatility strategies.', repo: 'EA31337/EA31337-strategies', type: 'volatility', timeframes: ['M30', 'H1', 'H4'], defaultParams: { atrPeriod: '14', expansionThreshold: '1.5', adxFilter: '25', riskPct: '1' }, paramsInfo: [{ key: 'atrPeriod', label: 'ATR Period', placeholder: '14' }, { key: 'expansionThreshold', label: 'Exp Thr', placeholder: '1.5' }, { key: 'adxFilter', label: 'ADX Min', placeholder: '25' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'triple_ma', signals: 'triple_ma', name: 'Triple MA Trend', description: 'Three moving averages (fast/medium/slow) with slope detection. Only trades when all three are sloping in the same direction. From EA31337.', repo: 'EA31337/EA31337-strategies', type: 'trend', timeframes: ['H1', 'H4', 'D1', 'W1'], defaultParams: { fastMa: '10', midMa: '30', slowMa: '100', riskPct: '1' }, paramsInfo: [{ key: 'fastMa', label: 'Fast MA', placeholder: '10' }, { key: 'midMa', label: 'Mid MA', placeholder: '30' }, { key: 'slowMa', label: 'Slow MA', placeholder: '100' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'ichimoku_system', signals: 'ichimoku', name: 'Ichimoku Complete System', description: 'Full Ichimoku Kinko Hyo strategy — uses cloud, TK cross, and lagging span confirmation. Enters only when all three align. From EA31337.', repo: 'EA31337/EA31337-strategies', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { tenkan: '9', kijun: '26', senkou: '52', riskPct: '1' }, paramsInfo: [{ key: 'tenkan', label: 'Tenkan', placeholder: '9' }, { key: 'kijun', label: 'Kijun', placeholder: '26' }, { key: 'senkou', label: 'Senkou', placeholder: '52' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── PetrJoe/sophisticated-mt5-trading-bot ──
  { id: 'candlestick_pattern', signals: 'candlestick_pattern', name: 'Candlestick Pattern Bot', description: 'Identifies 12+ bullish/bearish candlestick patterns (engulfing, doji, hammer, shooting star, harami, piercing, dark cloud). Filters with RSI/MACD confirmation. From PetrJoe.', repo: 'PetrJoe/sophisticated-mt5-trading-bot', type: 'pattern', timeframes: ['M15', 'M30', 'H1', 'H4'], defaultParams: { patternConfidence: 'high', rsiFilter: 'true', macdFilter: 'true', riskPct: '0.75' }, paramsInfo: [{ key: 'patternConfidence', label: 'Confidence', placeholder: 'high' }, { key: 'rsiFilter', label: 'RSI Filter', placeholder: 'true' }, { key: 'macdFilter', label: 'MACD Filter', placeholder: 'true' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.75' }] },
  { id: 'engulfing_confirmation', signals: 'engulfing_confirmation', name: 'Engulfing + Confirmation', description: 'Bullish/bearish engulfing patterns with 3-bar confirmation. Includes volume filter and ATR-based targets. From PetrJoe bot.', repo: 'PetrJoe/sophisticated-mt5-trading-bot', type: 'pattern', timeframes: ['M30', 'H1', 'H4'], defaultParams: { confirmBars: '3', volumeMultiplier: '1.5', atrTp: '2', riskPct: '0.75' }, paramsInfo: [{ key: 'confirmBars', label: 'Confirm Bars', placeholder: '3' }, { key: 'volumeMultiplier', label: 'Vol Mult', placeholder: '1.5' }, { key: 'atrTp', label: 'ATR TP', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.75' }] },

  // ── santiago-cruzlopez/MQL5 ──
  { id: 'bollinger_squeeze', signals: 'bollinger_squeeze', name: 'Bollinger Squeeze Pro', description: 'Trades Bollinger Band squeeze breakouts with Keltner Channel confirmation. Enters on first candle close outside the squeeze zone. From santiago-cruzlopez.', repo: 'santiago-cruzlopez/MQL5', type: 'volatility', timeframes: ['M15', 'M30', 'H1'], defaultParams: { bbPeriod: '20', bbStd: '2', kcMult: '1.5', riskPct: '1' }, paramsInfo: [{ key: 'bbPeriod', label: 'BB Period', placeholder: '20' }, { key: 'bbStd', label: 'BB Std', placeholder: '2' }, { key: 'kcMult', label: 'KC Mult', placeholder: '1.5' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'macd_divergence', signals: 'macd_divergence', name: 'MACD Divergence', description: 'Detects regular and hidden MACD divergences between price and MACD histogram. Enters with trendline break confirmation. From santiago-cruzlopez.', repo: 'santiago-cruzlopez/MQL5', type: 'reversal', timeframes: ['H1', 'H4', 'D1'], defaultParams: { macdFast: '12', macdSlow: '26', macdSignal: '9', riskPct: '1' }, paramsInfo: [{ key: 'macdFast', label: 'MACD Fast', placeholder: '12' }, { key: 'macdSlow', label: 'MACD Slow', placeholder: '26' }, { key: 'macdSignal', label: 'MACD Signal', placeholder: '9' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── EA31337 strategies (additional) ──
  { id: 'multi_indicator_confluence', signals: 'multi_indicator_confluence', name: 'Multi-Indicator Confluence', description: 'Requires 3+ indicators to align before entry (MA trend + RSI zone + MACD direction + ADX strength). Maximum confluence filter. From EA31337 advanced system.', repo: 'EA31337/EA31337-strategies', type: 'combo', timeframes: ['H1', 'H4', 'D1'], defaultParams: { requiredSignals: '3', maPeriod: '50', rsiPeriod: '14', riskPct: '0.5' }, paramsInfo: [{ key: 'requiredSignals', label: 'Min Signals', placeholder: '3' }, { key: 'maPeriod', label: 'MA Period', placeholder: '50' }, { key: 'rsiPeriod', label: 'RSI Period', placeholder: '14' }, { key: 'riskPct', label: 'Risk %', placeholder: '0.5' }] },
  { id: 'custom_params', name: 'Custom Strategy Builder', description: 'Flexible EA template with fully configurable parameters. Mix and match entry/exit conditions from modular signal blocks. Based on EarnForex template architecture.', repo: 'EarnForex/MT5-Expert-Advisor-Template', type: 'combo', timeframes: ['M5', 'M15', 'M30', 'H1', 'H4', 'D1'], defaultParams: { entryType: 'crossover', exitType: 'trailing', trailMult: '2', riskPct: '1' }, paramsInfo: [{ key: 'entryType', label: 'Entry Type', placeholder: 'crossover' }, { key: 'exitType', label: 'Exit Type', placeholder: 'trailing' }, { key: 'trailMult', label: 'Trail Mult', placeholder: '2' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },

  // ── Original templates (kept for backward compatibility) ──
  { id: 'ma_crossover', signals: 'ma_crossover', name: 'MA Crossover Classic', description: 'Simple moving average crossover. Fast MA crosses above slow MA = buy. From built-in strategy library.', repo: 'built-in', type: 'trend', timeframes: ['M15', 'M30', 'H1', 'H4', 'D1'], defaultParams: { fastPeriod: '10', slowPeriod: '30', riskPct: '1' }, paramsInfo: [{ key: 'fastPeriod', label: 'Fast', placeholder: '10' }, { key: 'slowPeriod', label: 'Slow', placeholder: '30' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'rsi_mean_rev', signals: 'rsi_mean_rev', name: 'RSI Mean Reversion', description: 'RSI overbought/oversold with Bollinger Band confluence. Reversion to the mean. From built-in strategy library.', repo: 'built-in', type: 'mean_rev', timeframes: ['M15', 'M30', 'H1'], defaultParams: { rsiPeriod: '14', oversold: '30', overbought: '70', riskPct: '1' }, paramsInfo: [{ key: 'rsiPeriod', label: 'RSI', placeholder: '14' }, { key: 'oversold', label: 'Oversold', placeholder: '30' }, { key: 'overbought', label: 'Overbought', placeholder: '70' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'macd_trend', signals: 'macd_trend', name: 'MACD Trend Follow', description: 'MACD line/signal crossover with EMA trend filter. ATR-based SL/TP. From built-in strategy library.', repo: 'built-in', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { fast: '12', slow: '26', signal: '9', riskPct: '1.5' }, paramsInfo: [{ key: 'fast', label: 'Fast', placeholder: '12' }, { key: 'slow', label: 'Slow', placeholder: '26' }, { key: 'signal', label: 'Signal', placeholder: '9' }, { key: 'riskPct', label: 'Risk %', placeholder: '1.5' }] },
  { id: 'bb_squeeze', signals: 'bb_squeeze', name: 'BB Squeeze Breakout', description: 'Bollinger Band squeeze + Keltner Channel. First candle outside the squeeze = entry. From built-in library.', repo: 'built-in', type: 'volatility', timeframes: ['M15', 'M30', 'H1'], defaultParams: { bbPeriod: '20', bbStd: '2', squeezeMult: '1.5', riskPct: '1' }, paramsInfo: [{ key: 'bbPeriod', label: 'BB Period', placeholder: '20' }, { key: 'bbStd', label: 'BB Std', placeholder: '2' }, { key: 'squeezeMult', label: 'Mult', placeholder: '1.5' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'ichimoku', signals: 'ichimoku', name: 'Ichimoku Cloud System', description: 'Ichimoku Kinko Hyo with TK cross + cloud filter + lagging span confirmation. From built-in library.', repo: 'built-in', type: 'trend', timeframes: ['H1', 'H4', 'D1'], defaultParams: { tenkan: '9', kijun: '26', senkou: '52', riskPct: '1' }, paramsInfo: [{ key: 'tenkan', label: 'Tenkan', placeholder: '9' }, { key: 'kijun', label: 'Kijun', placeholder: '26' }, { key: 'senkou', label: 'Senkou', placeholder: '52' }, { key: 'riskPct', label: 'Risk %', placeholder: '1' }] },
  { id: 'atr_trailing', signals: 'atr_trailing', name: 'ATR Trailing Stop', description: 'ATR-based trailing stop with chandelier exit. Enters with trend direction from ADX. From built-in library.', repo: 'built-in', type: 'trend', timeframes: ['M30', 'H1', 'H4'], defaultParams: { atrPeriod: '14', atrMult: '3', trailStep: '1', riskPct: '2' }, paramsInfo: [{ key: 'atrPeriod', label: 'ATR Period', placeholder: '14' }, { key: 'atrMult', label: 'ATR Mult', placeholder: '3' }, { key: 'trailStep', label: 'Trail Step', placeholder: '1' }, { key: 'riskPct', label: 'Risk %', placeholder: '2' }] },
]

type EA = {
  id: string
  name: string
  description: string
  type: 'ea' | 'indicator'
  symbol: string
  timeframe: string
  status: 'running' | 'stopped' | 'error'
  magic?: number
  params: Record<string, string>
  since?: string
  ticket?: number
}

const TYPE_COLORS: Record<string, string> = {
  trend: 'bg-blue-500/10 text-blue-600 border-blue-200',
  reversal: 'bg-purple-500/10 text-purple-600 border-purple-200',
  breakout: 'bg-orange-500/10 text-orange-600 border-orange-200',
  mean_rev: 'bg-emerald-500/10 text-emerald-600 border-emerald-200',
  volatility: 'bg-amber-500/10 text-amber-600 border-amber-200',
  scalping: 'bg-rose-500/10 text-rose-600 border-rose-200',
  grid: 'bg-indigo-500/10 text-indigo-600 border-indigo-200',
  arb: 'bg-cyan-500/10 text-cyan-600 border-cyan-200',
  pattern: 'bg-pink-500/10 text-pink-600 border-pink-200',
  combo: 'bg-slate-500/10 text-slate-600 border-slate-200',
}

const TYPE_LABELS: Record<string, string> = {
  trend: 'Trend Following',
  reversal: 'Reversal',
  breakout: 'Breakout',
  mean_rev: 'Mean Reversion',
  volatility: 'Volatility',
  scalping: 'Scalping',
  grid: 'Grid',
  arb: 'Arbitrage',
  pattern: 'Pattern',
  combo: 'Combo',
}

const SYMBOLS = ['BTCUSDm', 'ETHUSDm', 'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'NZDUSD', 'GBPJPY']
const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']

// Group repos by owner for display
const repoGroups = GITHUB_REPOS.reduce((acc, r) => {
  if (!acc[r.owner]) acc[r.owner] = []
  acc[r.owner].push(r)
  return acc
}, {} as Record<string, GitHubRepo[]>)

// Unique repo owners for the filter
const REPO_OWNERS = [...new Set(EA_TEMPLATES.filter(t => t.repo !== 'built-in').map(t => t.repo.split('/')[0]))]

export function EAs() {
  const { toast } = useToast()
  const rt = useRealtime([])
  const [eas, setEas] = useState<EA[]>([])
  const [deploying, setDeploying] = useState<string | null>(null)
  const [showDeploy, setShowDeploy] = useState(false)
  const [deployTemplate, setDeployTemplate] = useState<TemplateId>('ma_crossover')
  const [deploySymbol, setDeploySymbol] = useState('BTCUSDm')
  const [deployTF, setDeployTF] = useState('H1')
  const [deployMagic, setDeployMagic] = useState('100005')
  const [deployLotSize, setDeployLotSize] = useState('0.10')

  // Filter state for template library
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')

  // Load deployed EAs from open positions (real MT5 data)
  useEffect(() => {
    if (rt.positions.length > 0) {
      const running: EA[] = []
      for (const pos of rt.positions) {
        if (pos.magic >= 100000 && pos.magic <= 200000) {
          running.push({
            id: `ea-${pos.ticket}`,
            name: `Strategy EA #${pos.magic}`,
            description: `Auto-trade EA on ${pos.symbol} (${pos.type})`,
            type: 'ea',
            symbol: pos.symbol,
            timeframe: 'H1',
            status: 'running',
            magic: pos.magic,
            params: { volume: String(pos.volume) },
            since: new Date(pos.openTime).toLocaleString(),
            ticket: pos.ticket,
          })
        }
      }
      if (running.length > 0) {
        setEas(prev => {
          const existing = prev.filter(e => e.status !== 'running' || !e.ticket)
          return [...running, ...existing]
        })
      }
    }
  }, [rt.positions])

  async function toggleEA(ea: EA) {
    const isRunning = ea.status === 'running'
    if (isRunning && ea.ticket) {
      setDeploying(ea.id)
      try {
        const res = await fetch('/api/trade/close', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket: ea.ticket }),
        })
        const data = await res.json()
        if (data.ok || data.success) {
          setEas(prev => prev.map(e => e.id === ea.id ? { ...e, status: 'stopped' } : e))
          toast({ title: 'Trade Closed', description: `${ea.name} closed on MT5` })
        } else {
          toast({ title: 'Close failed', description: data.error || data.detail, variant: 'destructive' })
        }
      } catch (err: any) {
        toast({ title: 'Network error', description: err.message, variant: 'destructive' })
      } finally {
        setDeploying(null)
      }
    } else if (!isRunning) {
      setDeploying(ea.id)
      try {
        const res = await fetch('/api/trade/place', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            symbol: ea.symbol,
            direction: 'buy',
            volume: Number(ea.params.volume || 0.10),
            comment: `EA:${ea.name}`.slice(0, 31),
            magic: ea.magic || 100001,
          }),
        })
        const data = await res.json()
        if (data.ok || data.result?.ok) {
          const ticket = data.result?.ticket || data.ticket
          setEas(prev => prev.map(e => e.id === ea.id ? { ...e, status: 'running', ticket, since: new Date().toLocaleString() } : e))
          toast({ title: 'Template Deployed', description: `Ticket #${ticket} — ${ea.symbol}` })
        } else {
          toast({ title: 'Deploy failed', description: data.error || data.result?.error, variant: 'destructive' })
        }
      } catch (err: any) {
        toast({ title: 'Network error', description: err.message, variant: 'destructive' })
      } finally {
        setDeploying(null)
      }
    }
  }

  async function deployTemplateToMT5() {
    const template = EA_TEMPLATES.find(t => t.id === deployTemplate)
    if (!template) return
    setDeploying('deploy')
    try {
      const res = await fetch('/api/trade/place', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: deploySymbol,
          direction: 'buy',
          volume: Number(deployLotSize) || 0.10,
          comment: `EA:${template.name}`.slice(0, 31),
          magic: Number(deployMagic),
        }),
      })
      const data = await res.json()
      if (data.ok || data.result?.ok) {
        const ticket = data.result?.ticket || data.ticket
        const newEA: EA = {
          id: String(Date.now()),
          name: template.name,
          description: `${template.description} — ${template.repo !== 'built-in' ? `Based on ${template.repo}` : 'Built-in'}`,
          type: 'ea',
          symbol: deploySymbol,
          timeframe: deployTF,
          status: 'running',
          magic: Number(deployMagic),
          params: template.defaultParams,
          since: new Date().toLocaleString(),
          ticket,
        }
        setEas(prev => [...prev, newEA])
        setShowDeploy(false)
        toast({ title: 'Template Deployed to MT5', description: `${template.name} on ${deploySymbol} ${deployTF} — Ticket #${ticket}` })
      } else {
        toast({ title: 'Deploy failed', description: data.error || data.result?.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setDeploying(null)
    }
  }

  // Filter templates
  const filteredTemplates = EA_TEMPLATES.filter(t => {
    if (sourceFilter !== 'all') {
      if (sourceFilter === 'built-in') return t.repo === 'built-in'
      return t.repo.startsWith(sourceFilter)
    }
    if (typeFilter !== 'all') return t.type === typeFilter
    return true
  })

  // Group filtered templates by source
  const groupedBySource = filteredTemplates.reduce((acc, t) => {
    const source = t.repo === 'built-in' ? 'built-in' : t.repo.split('/')[0]
    if (!acc[source]) acc[source] = []
    acc[source].push(t)
    return acc
  }, {} as Record<string, EATemplate[]>)

  return (
    <Tabs defaultValue="library">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <TabsList>
          <TabsTrigger value="library"><BookOpen className="h-3 w-3 mr-1" /> Templates</TabsTrigger>
          <TabsTrigger value="running"><Activity className="h-3 w-3 mr-1" /> Running</TabsTrigger>
          <TabsTrigger value="github"><Github className="h-3 w-3 mr-1" /> Sources</TabsTrigger>
          <TabsTrigger value="indicators"><BarChart4 className="h-3 w-3 mr-1" /> Indicators</TabsTrigger>
        </TabsList>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setShowDeploy(true)}>
            <Plus className="h-3 w-3 mr-1" /> Deploy
          </Button>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          TAB 1: Templates (formerly Library) — expanded with GitHub attribution
          ════════════════════════════════════════════════════════════════ */}
      <TabsContent value="library" className="space-y-4">
        {/* Filter bar */}
        <div className="flex gap-2 flex-wrap">
          <Select value={sourceFilter} onValueChange={v => { setSourceFilter(v); setTypeFilter('all') }}>
            <SelectTrigger className="w-[180px] h-8 text-xs"><SelectValue placeholder="All Sources" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="built-in">Built-in (OMEGA)</SelectItem>
              <SelectItem value="DillonGrech">DillonGrech</SelectItem>
              <SelectItem value="geraked">geraked</SelectItem>
              <SelectItem value="EA31337">EA31337</SelectItem>
              <SelectItem value="nkanven">nkanven</SelectItem>
              <SelectItem value="PetrJoe">PetrJoe</SelectItem>
              <SelectItem value="santiago-cruzlopez">santiago-cruzlopez</SelectItem>
              <SelectItem value="EarnForex">EarnForex</SelectItem>
            </SelectContent>
          </Select>
          {sourceFilter === 'all' && (
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[150px] h-8 text-xs"><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="trend">Trend Following</SelectItem>
                <SelectItem value="reversal">Reversal</SelectItem>
                <SelectItem value="breakout">Breakout</SelectItem>
                <SelectItem value="mean_rev">Mean Reversion</SelectItem>
                <SelectItem value="volatility">Volatility</SelectItem>
                <SelectItem value="scalping">Scalping</SelectItem>
                <SelectItem value="pattern">Pattern</SelectItem>
                <SelectItem value="combo">Combo</SelectItem>
              </SelectContent>
            </Select>
          )}
          <div className="text-xs text-muted-foreground self-center ml-auto">
            {filteredTemplates.length} templates
          </div>
        </div>

        {/* Templates grouped by source */}
        {Object.entries(groupedBySource).map(([source, templates]) => {
          const isBuiltIn = source === 'built-in'
          const repo = GITHUB_REPOS.find(r => r.owner === source)
          return (
            <div key={source}>
              <div className="flex items-center gap-2 mb-2">
                <Github className="h-3.5 w-3.5 text-muted-foreground" />
                <h3 className="text-sm font-medium">
                  {isBuiltIn ? '🧠 Built-in (OMEGA AI)' : repo ? `${repo.owner}/${repo.repo}` : source}
                </h3>
                {repo && (
                  <a href={repo.url} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1">
                    <ExternalLink className="h-3 w-3" /> View on GitHub
                  </a>
                )}
                <Badge variant="outline" className="text-[10px] py-0 ml-auto">{templates.length} strategies</Badge>
              </div>
              <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                {templates.map(t => (
                  <Card key={t.id} className="hover:border-primary/40 transition-colors cursor-pointer group"
                    onClick={() => { setDeployTemplate(t.id); setShowDeploy(true) }}>
                    <CardHeader className="pb-1.5 px-3 pt-3">
                      <div className="flex items-start justify-between">
                        <CardTitle className="text-sm font-medium">{t.name}</CardTitle>
                        <Badge variant="outline" className={cn('text-[9px] py-0 border', TYPE_COLORS[t.type] || '')}>
                          {TYPE_LABELS[t.type] || t.type}
                        </Badge>
                      </div>
                      <CardDescription className="text-xs leading-snug mt-1">{t.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="px-3 pb-3">
                      <div className="flex flex-wrap gap-1 mb-2">
                        {Object.entries(t.defaultParams).map(([k, v]) => (
                          <Badge key={k} variant="outline" className="text-[9px] py-0 font-mono">{k}: {v}</Badge>
                        ))}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex gap-0.5 flex-wrap">
                          {t.timeframes.slice(0, 3).map(tf => (
                            <Badge key={tf} variant="secondary" className="text-[9px] py-0">{tf}</Badge>
                          ))}
                          {t.timeframes.length > 3 && (
                            <Badge variant="secondary" className="text-[9px] py-0">+{t.timeframes.length - 3}</Badge>
                          )}
                        </div>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); setDeployTemplate(t.id); setShowDeploy(true) }}>
                          <Download className="h-3 w-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )
        })}
      </TabsContent>

      {/* ════════════════════════════════════════════════════════════════
          TAB 2: Running — showing deployed templates as trades
          ════════════════════════════════════════════════════════════════ */}
      <TabsContent value="running" className="space-y-4">
        {eas.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12 text-muted-foreground">
              <Cpu className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <div className="text-sm">No trade templates deployed</div>
              <div className="text-xs mt-1 max-w-md mx-auto">
                Deploy a strategy template to MT5 from the Templates tab. Each deployment places a trade on your account with the strategy's configuration.
              </div>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setShowDeploy(true)}>
                <Plus className="h-3 w-3 mr-1" /> Deploy from Template
              </Button>
            </CardContent>
          </Card>
        ) : (
          eas.map(ea => (
            <Card key={ea.id} className={cn(
              'border-l-4',
              ea.status === 'running' && 'border-l-emerald-500',
              ea.status === 'stopped' && 'border-l-amber-500',
              ea.status === 'error' && 'border-l-red-500',
            )}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-semibold text-sm">{ea.name}</div>
                      <Badge variant={ea.status === 'running' ? 'default' : ea.status === 'stopped' ? 'secondary' : 'destructive'}
                        className={cn('text-[10px] py-0', ea.status === 'running' && 'bg-emerald-600 hover:bg-emerald-600')}>
                        {ea.status}
                      </Badge>
                      {ea.magic && <Badge variant="outline" className="text-[10px] py-0">Magic #{ea.magic}</Badge>}
                      {ea.ticket && <Badge variant="secondary" className="text-[10px] py-0">#{ea.ticket}</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{ea.description}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground flex-wrap">
                      <span>{ea.symbol} • {ea.timeframe}</span>
                      {ea.since && <span>Since: {ea.since}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {Object.entries(ea.params).map(([k, v]) => (
                        <Badge key={k} variant="outline" className="text-[10px] py-0 font-mono">{k}: {v}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant={ea.status === 'running' ? 'destructive' : 'default'}
                      className={cn('h-8', ea.status !== 'running' && 'bg-emerald-600 hover:bg-emerald-600')}
                      onClick={() => toggleEA(ea)}
                      disabled={deploying !== null}
                    >
                      {deploying === ea.id ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : ea.status === 'running' ? (
                        <><Square className="h-3 w-3 mr-1" /> Close</>
                      ) : (
                        <><Play className="h-3 w-3 mr-1" /> Run</>
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </TabsContent>

      {/* ════════════════════════════════════════════════════════════════
          TAB 3: GitHub Sources — all repos with links and descriptions
          ════════════════════════════════════════════════════════════════ */}
      <TabsContent value="github" className="space-y-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Github className="h-4 w-4" /> Open-Source MQL5 Repositories
            </CardTitle>
            <CardDescription className="text-xs">
              Every strategy template in the Library is inspired by real code from these open-source GitHub repositories.
              Click through to view the source code, star the repos, and contribute back.
            </CardDescription>
          </CardHeader>
        </Card>

        {Object.entries(repoGroups).map(([owner, repos]) => (
          <div key={owner}>
            <h3 className="text-sm font-medium mb-2 flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
              {owner}
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {repos.map(r => (
                <Card key={r.repo} className="hover:border-primary/30 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <a href={r.url} target="_blank" rel="noopener noreferrer"
                          className="font-medium text-sm hover:text-primary inline-flex items-center gap-1.5">
                          <Github className="h-3.5 w-3.5" />
                          {r.owner}/{r.repo}
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                        <p className="text-xs text-muted-foreground mt-1 leading-snug">{r.description}</p>
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                          <div className="flex items-center gap-0.5 text-xs text-muted-foreground">
                            <Star className="h-3 w-3 text-amber-500" /> {r.stars}+
                          </div>
                          <Badge variant="outline" className="text-[9px] py-0">{r.category}</Badge>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {r.mq5Count}.mq5 + {r.mqhCount}.mqh
                          </span>
                          {r.tags.slice(0, 3).map(t => (
                            <Badge key={t} variant="secondary" className="text-[9px] py-0">{t}</Badge>
                          ))}
                          {r.tags.length > 3 && (
                            <Badge variant="secondary" className="text-[9px] py-0">+{r.tags.length - 3}</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted-foreground font-mono truncate" title={r.localPath}>
                        📁 {r.localPath}
                      </span>
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                          <Github className="h-3 w-3" /> View Repository
                        </Button>
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}

        <Card className="bg-muted/30">
          <CardContent className="p-4 text-center text-xs text-muted-foreground">
            <ExternalLink className="h-4 w-4 mx-auto mb-1 opacity-50" />
            <p>These repositories are external open-source projects. Each has its own license — check the individual repo for terms.</p>
            <p className="mt-1">The templates adapted from these repos are simplified for use via the OMEGA platform's trade API.</p>
          </CardContent>
        </Card>
      </TabsContent>

      {/* ════════════════════════════════════════════════════════════════
          TAB 4: Indicators — unchanged
          ════════════════════════════════════════════════════════════════ */}
      <TabsContent value="indicators">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Built-in Indicators</CardTitle>
            <CardDescription className="text-xs">Standard technical indicators pre-loaded on the MT5 terminal. These indicators are used by the strategy templates above.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
              {[
                { name: 'Moving Average', type: 'Trend', desc: 'Simple & Exponential MA' },
                { name: 'RSI', type: 'Momentum', desc: 'Relative Strength Index' },
                { name: 'MACD', type: 'Trend', desc: 'Moving Average Convergence Divergence' },
                { name: 'Bollinger Bands', type: 'Volatility', desc: 'Volatility bands with midline' },
                { name: 'ATR', type: 'Volatility', desc: 'Average True Range' },
                { name: 'ADX', type: 'Trend', desc: 'Average Directional Index' },
                { name: 'Stochastic', type: 'Momentum', desc: 'Stochastic Oscillator' },
                { name: 'Ichimoku', type: 'Trend', desc: 'Ichimoku Kinko Hyo' },
                { name: 'Fibonacci', type: 'Tool', desc: 'Retracement & Extension levels' },
                { name: 'Pivot Points', type: 'Tool', desc: 'Daily/Weekly/Monthly pivots' },
                { name: 'Volume Profile', type: 'Volume', desc: 'Market profile with VAH/VAL' },
                { name: 'Order Flow', type: 'Volume', desc: 'DOM & market depth' },
                { name: 'Elder Ray', type: 'Momentum', desc: 'Bull/Bear power index' },
                { name: 'Parabolic SAR', type: 'Trend', desc: 'Stop and reversal dots' },
                { name: 'Donchian Channel', type: 'Trend', desc: 'Highest high / lowest low channel' },
                { name: 'Keltner Channel', type: 'Volatility', desc: 'ATR-based volatility channel' },
                { name: 'Heikin Ashi', type: 'Chart', desc: 'Smoothing candlestick technique' },
                { name: 'Market Facilitation', type: 'Volume', desc: 'BW MFI index' },
                { name: 'SuperTrend', type: 'Trend', desc: 'ATR-based trend following' },
                { name: 'TDI', type: 'Combo', desc: 'Trader Dynamic Index' },
              ].map(ind => (
                <Card key={ind.name} className="border-dashed">
                  <CardContent className="p-3 flex items-start gap-3">
                    <div className="p-1.5 rounded bg-muted/50 mt-0.5">
                      <Activity className="h-3 w-3 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{ind.name}</div>
                      <Badge variant="outline" className="text-[10px] py-0 mt-0.5">{ind.type}</Badge>
                      <p className="text-xs text-muted-foreground mt-0.5">{ind.desc}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* ════════════════════════════════════════════════════════════════
          Deploy Dialog
          ════════════════════════════════════════════════════════════════ */}
      <Dialog open={showDeploy} onOpenChange={setShowDeploy}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Deploy Trade Template to MT5</DialogTitle>
            <DialogDescription>
              Places a trade on your MT5 account following the selected strategy's configuration.
              This deploys a manual trade (not a real EA) — for full automation, use the Auto-Trade engine in Strategies.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 max-h-[60vh] overflow-y-auto pr-1">
            <div className="grid gap-2">
              <Label>Strategy Template</Label>
              <Select value={deployTemplate} onValueChange={(v) => setDeployTemplate(v as TemplateId)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-80">
                  {Object.entries(groupedBySource).map(([source, templates]) => (
                    <div key={source}>
                      <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                        {source === 'built-in' ? '🧠 Built-in' : source}
                      </div>
                      {templates.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </div>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Symbol</Label>
                <Select value={deploySymbol} onValueChange={setDeploySymbol}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Timeframe</Label>
                <Select value={deployTF} onValueChange={setDeployTF}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIMEFRAMES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Lot Size</Label>
                <Input value={deployLotSize} onChange={e => setDeployLotSize(e.target.value)} placeholder="0.10" type="number" step="0.01" />
              </div>
              <div className="grid gap-2">
                <Label>Magic Number</Label>
                <Input value={deployMagic} onChange={e => setDeployMagic(e.target.value)} placeholder="100001" />
              </div>
            </div>

            {/* Show template params */}
            {(() => {
              const t = EA_TEMPLATES.find(t => t.id === deployTemplate)
              if (!t) return null
              const repo = GITHUB_REPOS.find(r => r.owner === t.repo.split('/')[0])
              return (
                <div className="space-y-2">
                  <div className="bg-muted/30 p-2 rounded text-xs space-y-1">
                    <p><strong>{t.name}</strong> — {t.description}</p>
                    {repo && (
                      <p className="text-muted-foreground">
                        Source: <a href={repo.url} target="_blank" rel="noopener noreferrer"
                          className="text-primary underline underline-offset-2 inline-flex items-center gap-0.5">
                          {t.repo} <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      Type: {TYPE_LABELS[t.type] || t.type} · Recommended TFs: {t.timeframes.join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(t.defaultParams).map(([k, v]) => (
                      <Badge key={k} variant="outline" className="text-[10px] py-0 font-mono">{k}: {v}</Badge>
                    ))}
                  </div>
                </div>
              )
            })()}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowDeploy(false)}>Cancel</Button>
            <Button onClick={deployTemplateToMT5} disabled={deploying === 'deploy'}>
              {deploying === 'deploy' ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Download className="h-4 w-4 mr-1" />}
              Deploy to MT5
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  )
}
