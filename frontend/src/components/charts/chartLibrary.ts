export interface ChartLibraryEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  script: string;
}

/** The picker groups a script joins, in menu order. Strategies land in their own
 *  group so the chart's Indicators menu never mixes them with studies. */
export const CHART_LIBRARY_CATEGORIES = [
  "Trend",
  "Momentum",
  "Volatility",
  "Volume",
  "Strategies",
] as const;

export type ChartLibraryCategory = (typeof CHART_LIBRARY_CATEGORIES)[number];

/** Scripts that open positions when run on the chart. */
export function isStrategyScript(script: string): boolean {
  return /(^|\n)\s*strategy\s*\(/.test(script);
}

const V5 = "//@version=5";

/** `indicator(...)` header with a title, overlay flag and optional format hints. */
function study(title: string, overlay: boolean): string {
  return `${V5}\nindicator("${title}", overlay=${overlay})`;
}

/**
 * The Pine Script shelf: studies and strategies a reader can add in one click
 * from the Indicators menu or the Studio's Library tab.
 *
 * Every entry is EXECUTED by PineTS in `chartLibrary.test.ts` on synthetic bars
 * before it ships, so a script that does not compile (or throws mid-series)
 * never reaches the menu. Write plain v5: `input.*`, `ta.*`, `math.*`, plots,
 * `hline`/`fill`/`bgcolor`, `alertcondition`, and `strategy.*` entries/exits.
 */
export const CHART_LIBRARY: ChartLibraryEntry[] = [
  // ── Trend ────────────────────────────────────────────────────────────────
  {
    id: "sma",
    name: "Simple Moving Average",
    category: "Trend",
    description: "Smooth price over a chosen lookback period.",
    script: `${study("Simple Moving Average", true)}\nlength = input.int(20, "Length", minval=1)\nplot(ta.sma(close, length), "SMA", color=color.blue, linewidth=2)`,
  },
  {
    id: "ema",
    name: "Exponential Moving Average",
    category: "Trend",
    description: "A moving average weighted toward recent prices.",
    script: `${study("Exponential Moving Average", true)}\nlength = input.int(20, "Length", minval=1)\nplot(ta.ema(close, length), "EMA", color=color.orange, linewidth=2)`,
  },
  {
    id: "wma",
    name: "Weighted Moving Average",
    category: "Trend",
    description: "Linear weights on the last N closes; reacts faster than an SMA.",
    script: `${study("Weighted Moving Average", true)}\nlength = input.int(20, "Length", minval=1)\nplot(ta.wma(close, length), "WMA", color=color.purple, linewidth=2)`,
  },
  {
    id: "hull",
    name: "Hull Moving Average",
    category: "Trend",
    description: "A fast, low-lag average with a smooth curve.",
    script: `${study("Hull Moving Average", true)}\nlength = input.int(21, "Length", minval=2)\nplot(ta.hma(close, length), "HMA", color=color.teal, linewidth=2)`,
  },
  {
    id: "ema-ribbon",
    name: "EMA Ribbon",
    category: "Trend",
    description: "Four EMAs stacked in the trend direction; a fill shows compression.",
    script: `${study("EMA Ribbon", true)}\nfast = ta.ema(close, 8)\nmid1 = ta.ema(close, 13)\nmid2 = ta.ema(close, 21)\nslow = ta.ema(close, 34)\na = plot(fast, "EMA 8", color=color.new(color.green, 0))\nb = plot(slow, "EMA 34", color=color.new(color.red, 0))\nplot(mid1, "EMA 13", color=color.new(color.green, 40))\nplot(mid2, "EMA 21", color=color.new(color.red, 40))\nfill(a, b, color=color.new(color.blue, 92))`,
  },
  {
    id: "supertrend",
    name: "Supertrend",
    category: "Trend",
    description: "An ATR-scaled trend line that flips side when price closes through it.",
    script: `${study("Supertrend", true)}\nfactor = input.float(3.0, "Factor", minval=0.5, step=0.1)\natrLength = input.int(10, "ATR Length", minval=1)\n[trend, direction] = ta.supertrend(factor, atrLength)\nup = direction < 0 ? trend : na\ndown = direction > 0 ? trend : na\nplot(up, "Up trend", color=color.green, style=plot.style_linebr, linewidth=2)\nplot(down, "Down trend", color=color.red, style=plot.style_linebr, linewidth=2)\nalertcondition(ta.crossover(close, trend), "Supertrend flip up")\nalertcondition(ta.crossunder(close, trend), "Supertrend flip down")`,
  },
  {
    id: "donchian",
    name: "Donchian Channels",
    category: "Trend",
    description: "The highest high and lowest low of the lookback, with a midpoint.",
    script: `${study("Donchian Channels", true)}\nlength = input.int(20, "Length", minval=1)\nupper = ta.highest(high, length)\nlower = ta.lowest(low, length)\nmiddle = (upper + lower) / 2\npu = plot(upper, "Upper", color=color.new(color.blue, 0))\npl = plot(lower, "Lower", color=color.new(color.blue, 0))\nplot(middle, "Midpoint", color=color.new(color.gray, 0), style=plot.style_circles)\nfill(pu, pl, color=color.new(color.blue, 95))`,
  },
  {
    id: "psar",
    name: "Parabolic SAR",
    category: "Trend",
    description: "Stop-and-reverse dots that accelerate with the trend.",
    script: `${study("Parabolic SAR", true)}\nstart = input.float(0.02, "Start", step=0.01)\ninc = input.float(0.02, "Increment", step=0.01)\nmaxValue = input.float(0.2, "Max", step=0.01)\nsar = ta.sar(start, inc, maxValue)\ncolor c = sar < close ? color.green : color.red\nplot(sar, "SAR", color=c, style=plot.style_circles, linewidth=2)`,
  },
  {
    id: "adx-dmi",
    name: "ADX / DMI",
    category: "Trend",
    description: "Directional movement with trend strength; ADX above 25 marks a trend.",
    script: `${study("ADX / DMI", false)}\nlength = input.int(14, "DI Length", minval=1)\nsmooth = input.int(14, "ADX Smoothing", minval=1)\n[diPlus, diMinus, adx] = ta.dmi(length, smooth)\nplot(diPlus, "+DI", color=color.green)\nplot(diMinus, "-DI", color=color.red)\nplot(adx, "ADX", color=color.blue, linewidth=2)\nhline(25, "Trend threshold", color=color.new(color.gray, 40))`,
  },
  {
    id: "linreg-channel",
    name: "Linear Regression Channel",
    category: "Trend",
    description: "A best-fit line through the lookback with standard-deviation bands.",
    script: `${study("Linear Regression Channel", true)}\nlength = input.int(100, "Length", minval=2)\nmult = input.float(2.0, "Deviation", minval=0.1, step=0.1)\nmid = ta.linreg(close, length, 0)\ndev = ta.stdev(close, length) * mult\npu = plot(mid + dev, "Upper", color=color.new(color.blue, 30))\npl = plot(mid - dev, "Lower", color=color.new(color.blue, 30))\nplot(mid, "Regression", color=color.orange, linewidth=2)\nfill(pu, pl, color=color.new(color.blue, 94))`,
  },

  // ── Momentum ─────────────────────────────────────────────────────────────
  {
    id: "rsi",
    name: "Relative Strength Index (RSI)",
    category: "Momentum",
    description: "Momentum oscillator on a 0–100 scale with overbought/oversold bands.",
    script: `${study("Relative Strength Index", false)}\nlength = input.int(14, "Length", minval=1)\noverbought = input.int(70, "Overbought", minval=50, maxval=100)\noversold = input.int(30, "Oversold", minval=0, maxval=50)\nr = ta.rsi(close, length)\nplot(r, "RSI", color=color.purple, linewidth=2)\nhline(overbought, "Overbought", color=color.new(color.red, 40))\nhline(oversold, "Oversold", color=color.new(color.green, 40))\nhline(50, "Midline", color=color.new(color.gray, 60))\nalertcondition(ta.crossover(r, overbought), "RSI overbought")\nalertcondition(ta.crossunder(r, oversold), "RSI oversold")`,
  },
  {
    id: "rsi-divergence",
    name: "RSI Divergence",
    category: "Momentum",
    description: "Flags a lower price low with a higher RSI low (and the mirror).",
    script: `${study("RSI Divergence", false)}\nlength = input.int(14, "RSI Length", minval=1)\nlookback = input.int(5, "Pivot Lookback", minval=1)\nr = ta.rsi(close, length)\nplot(r, "RSI", color=color.purple)\nlowPivot = ta.pivotlow(low, lookback, lookback)\nhighPivot = ta.pivothigh(high, lookback, lookback)\nprevLow = ta.valuewhen(not na(lowPivot), low, 1)\nprevHigh = ta.valuewhen(not na(highPivot), high, 1)\nprevLowRsi = ta.valuewhen(not na(lowPivot), r, 1)\nprevHighRsi = ta.valuewhen(not na(highPivot), r, 1)\nbullish = not na(lowPivot) and low < prevLow and r > prevLowRsi\nbearish = not na(highPivot) and high > prevHigh and r < prevHighRsi\nplot(bullish ? r : na, "Bullish divergence", color=color.green, style=plot.style_circles, linewidth=3)\nplot(bearish ? r : na, "Bearish divergence", color=color.red, style=plot.style_circles, linewidth=3)`,
  },
  {
    id: "stochastic",
    name: "Stochastic",
    category: "Momentum",
    description: "Where the close sits in the recent range, smoothed with a signal line.",
    script: `${study("Stochastic", false)}\nkLength = input.int(14, "%K Length", minval=1)\nsmooth = input.int(3, "%K Smoothing", minval=1)\ndLength = input.int(3, "%D Length", minval=1)\nk = ta.sma(ta.stoch(close, high, low, kLength), smooth)\nd = ta.sma(k, dLength)\nplot(k, "%K", color=color.blue, linewidth=2)\nplot(d, "%D", color=color.orange)\nhline(80, "Overbought", color=color.new(color.red, 40))\nhline(20, "Oversold", color=color.new(color.green, 40))`,
  },
  {
    id: "stoch-rsi",
    name: "Stochastic RSI",
    category: "Momentum",
    description: "The Stochastic applied to RSI: a faster, tighter oscillator.",
    script: `${study("Stochastic RSI", false)}\nrsiLength = input.int(14, "RSI Length", minval=1)\nstochLength = input.int(14, "Stochastic Length", minval=1)\nr = ta.rsi(close, rsiLength)\nk = ta.stoch(r, r, r, stochLength)\nplot(k, "Stoch RSI", color=color.teal, linewidth=2)\nhline(80, "Overbought", color=color.new(color.red, 40))\nhline(20, "Oversold", color=color.new(color.green, 40))`,
  },
  {
    id: "macd",
    name: "MACD",
    category: "Momentum",
    description: "Compare fast and slow averages with a signal line and histogram.",
    script: `${study("MACD", false)}\nfastLength = input.int(12, "Fast Length", minval=1)\nslowLength = input.int(26, "Slow Length", minval=1)\nsignalLength = input.int(9, "Signal Smoothing", minval=1)\n[macdLine, signalLine, histogram] = ta.macd(close, fastLength, slowLength, signalLength)\nplot(macdLine, "MACD", color=color.blue, linewidth=2)\nplot(signalLine, "Signal", color=color.orange)\nplot(histogram, "Histogram", style=plot.style_histogram, color=histogram >= 0 ? color.new(color.green, 40) : color.new(color.red, 40))\nhline(0, "Zero", color=color.new(color.gray, 60))`,
  },
  {
    id: "cci",
    name: "Commodity Channel Index",
    category: "Momentum",
    description: "Deviation from the typical price's own average, as a ±100 band.",
    script: `${study("Commodity Channel Index", false)}\nlength = input.int(20, "Length", minval=1)\ncci = ta.cci(close, length)\nplot(cci, "CCI", color=color.blue, linewidth=2)\nhline(100, "Overbought", color=color.new(color.red, 40))\nhline(-100, "Oversold", color=color.new(color.green, 40))\nhline(0, "Zero", color=color.new(color.gray, 60))`,
  },
  {
    id: "awesome-oscillator",
    name: "Awesome Oscillator",
    category: "Momentum",
    description: "Fast minus slow average of the midpoint, as a momentum histogram.",
    script: `${study("Awesome Oscillator", false)}\nfast = input.int(5, "Fast", minval=1)\nslow = input.int(34, "Slow", minval=2)\nao = ta.sma(hl2, fast) - ta.sma(hl2, slow)\nplot(ao, "AO", style=plot.style_histogram, color=ao >= 0 ? color.new(color.green, 30) : color.new(color.red, 30))\nhline(0, "Zero", color=color.new(color.gray, 60))`,
  },
  {
    id: "williams-r",
    name: "Williams %R",
    category: "Momentum",
    description: "The close's position in the range, inverted to sit below zero.",
    script: `${study("Williams %R", false)}\nlength = input.int(14, "Length", minval=1)\nw = ta.wpr(length)\nplot(w, "%R", color=color.blue, linewidth=2)\nhline(-20, "Overbought", color=color.new(color.red, 40))\nhline(-80, "Oversold", color=color.new(color.green, 40))`,
  },
  {
    id: "momentum",
    name: "Momentum / ROC",
    category: "Momentum",
    description: "Rate of change over the lookback, zero-line centred.",
    script: `${study("Momentum / ROC", false)}\nlength = input.int(10, "Length", minval=1)\nmom = ta.mom(close, length)\nroc = ta.roc(close, length)\nplot(mom, "Momentum", color=color.blue, linewidth=2)\nplot(roc, "ROC %", color=color.orange)\nhline(0, "Zero", color=color.new(color.gray, 60))`,
  },

  // ── Volatility ───────────────────────────────────────────────────────────
  {
    id: "bollinger",
    name: "Bollinger Bands",
    category: "Volatility",
    description: "An average with ±N standard-deviation bands and a squeeze fill.",
    script: `${study("Bollinger Bands", true)}\nlength = input.int(20, "Length", minval=2)\nmult = input.float(2.0, "StdDev", minval=0.1, step=0.1)\n[middle, upper, lower] = ta.bb(close, length, mult)\npu = plot(upper, "Upper", color=color.new(color.blue, 20))\npl = plot(lower, "Lower", color=color.new(color.blue, 20))\nplot(middle, "Basis", color=color.new(color.orange, 0), linewidth=2)\nfill(pu, pl, color=color.new(color.blue, 95))`,
  },
  {
    id: "keltner",
    name: "Keltner Channels",
    category: "Volatility",
    description: "An EMA with ATR-scaled channels; the squeeze pairs it with Bollinger.",
    script: `${study("Keltner Channels", true)}\nlength = input.int(20, "Length", minval=2)\nmult = input.float(2.0, "ATR Mult", minval=0.1, step=0.1)\nuseExp = input.bool(true, "Use EMA")\n[center, upper, lower] = ta.kc(close, length, mult, useExp)\npu = plot(upper, "Upper", color=color.new(color.teal, 25))\npl = plot(lower, "Lower", color=color.new(color.teal, 25))\nplot(center, "Basis", color=color.new(color.teal, 0), linewidth=2)\nfill(pu, pl, color=color.new(color.teal, 94))`,
  },
  {
    id: "atr",
    name: "Average True Range",
    category: "Volatility",
    description: "Average bar range: the volatility input for stops and sizing.",
    script: `${study("Average True Range", false)}\nlength = input.int(14, "Length", minval=1)\natr = ta.atr(length)\nplot(atr, "ATR", color=color.orange, linewidth=2)`,
  },
  {
    id: "atr-stops",
    name: "ATR Stop Bands",
    category: "Volatility",
    description: "Ratchet ATR stops that follow the trend and only tighten.",
    script: `${study("ATR Stop Bands", true)}\nlength = input.int(14, "ATR Length", minval=1)\nmult = input.float(2.0, "Multiplier", minval=0.5, step=0.1)\natr = ta.atr(length)\nvar float up = na\nvar float down = na\nup := na(up[1]) ? close - atr * mult : math.max(up[1], close - atr * mult)\ndown := na(down[1]) ? close + atr * mult : math.min(down[1], close + atr * mult)\ntrendUp = close > down[1]\nplot(trendUp ? up : na, "Long stop", color=color.green, style=plot.style_linebr, linewidth=2)\nplot(trendUp ? na : down, "Short stop", color=color.red, style=plot.style_linebr, linewidth=2)`,
  },
  {
    id: "historical-volatility",
    name: "Historical Volatility",
    category: "Volatility",
    description: "Annualised standard deviation of log returns.",
    script: `${study("Historical Volatility", false)}\nlength = input.int(20, "Length", minval=2)\nannual = input.int(252, "Annualisation", minval=1)\nreturns = math.log(close / close[1])\nvol = ta.stdev(returns, length) * math.sqrt(annual) * 100\nplot(vol, "HV %", color=color.purple, linewidth=2)`,
  },
  {
    id: "squeeze",
    name: "Bollinger Squeeze",
    category: "Volatility",
    description: "Bollinger width against its own range: dots mark compression.",
    script: `${study("Bollinger Squeeze", false)}\nlength = input.int(20, "Length", minval=2)\nmult = input.float(2.0, "StdDev", minval=0.1, step=0.1)\n[middle, upper, lower] = ta.bb(close, length, mult)\nwidth = (upper - lower) / middle\npercent = ta.percentrank(width, length)\nsqueeze = percent < 20\nplot(width, "Band width", color=color.blue, linewidth=2)\nplot(squeeze ? width : na, "Squeeze", color=color.orange, style=plot.style_circles, linewidth=3)\nhline(0, "Zero", color=color.new(color.gray, 60))`,
  },

  // ── Volume ───────────────────────────────────────────────────────────────
  {
    id: "volume",
    name: "Volume",
    category: "Volume",
    description: "Bar volume, tinted by the bar's direction.",
    script: `${study("Volume", false)}\nplot(volume, "Volume", style=plot.style_columns, color=close >= open ? color.new(color.green, 40) : color.new(color.red, 40))\nplot(ta.sma(volume, 20), "Volume SMA 20", color=color.orange)`,
  },
  {
    id: "obv",
    name: "On-Balance Volume",
    category: "Volume",
    description: "Cumulative signed volume: pressure without price.",
    script: `${study("On-Balance Volume", false)}\nplot(ta.obv, "OBV", color=color.blue, linewidth=2)\nplot(ta.sma(ta.obv, 20), "OBV SMA 20", color=color.orange)`,
  },
  {
    id: "vwap",
    name: "VWAP",
    category: "Volume",
    description: "Volume-weighted average price for the session, with deviation bands.",
    script: `${study("VWAP", true)}\nmult = input.float(1.0, "Band Multiplier", minval=0.1, step=0.1)\nv = ta.vwap\nplot(v, "VWAP", color=color.blue, linewidth=2)\ndev = ta.stdev(close, 20) * mult\nplot(v + dev, "Upper band", color=color.new(color.blue, 45))\nplot(v - dev, "Lower band", color=color.new(color.blue, 45))`,
  },
  {
    id: "mfi",
    name: "Money Flow Index",
    category: "Volume",
    description: "Volume-weighted RSI, on a 0–100 scale.",
    script: `${study("Money Flow Index", false)}\nlength = input.int(14, "Length", minval=1)\nm = ta.mfi(hlc3, length)\nplot(m, "MFI", color=color.teal, linewidth=2)\nhline(80, "Overbought", color=color.new(color.red, 40))\nhline(20, "Oversold", color=color.new(color.green, 40))`,
  },
  {
    id: "pvt",
    name: "Price Volume Trend",
    category: "Volume",
    description: "Cumulative volume scaled by the bar's return.",
    script: `${study("Price Volume Trend", false)}\nplot(ta.pvt, "PVT", color=color.purple, linewidth=2)\nplot(ta.sma(ta.pvt, 20), "PVT SMA 20", color=color.orange)`,
  },
  {
    id: "accumulation",
    name: "Accumulation / Distribution",
    category: "Volume",
    description: "Where each bar's volume sits inside its range, cumulated.",
    script: `${study("Accumulation / Distribution", false)}\nplot(ta.accdist, "A/D", color=color.blue, linewidth=2)\nplot(ta.sma(ta.accdist, 20), "A/D SMA 20", color=color.orange)`,
  },
  {
    id: "volume-ratio",
    name: "Volume Ratio",
    category: "Volume",
    description: "Today's volume against its own average: expansion or drying up.",
    script: `${study("Volume Ratio", false)}\nlength = input.int(20, "Average Length", minval=1)\navg = ta.sma(volume, length)\nratio = avg > 0 ? volume / avg : na\nplot(ratio, "Volume ratio", style=plot.style_columns, color=ratio >= 1 ? color.new(color.green, 30) : color.new(color.red, 30))\nhline(1, "Average", color=color.new(color.gray, 30))`,
  },

  // ── Strategies ───────────────────────────────────────────────────────────
  {
    id: "ema-cross",
    name: "EMA Cross Strategy",
    category: "Strategies",
    description: "Long on a fast EMA crossing above a slow one, flat on the reverse.",
    script: `${V5}\nstrategy("EMA Cross Strategy", overlay=true, initial_capital=10000, commission_type=strategy.commission.percent, commission_value=0.04)\nfastLength = input.int(12, "Fast EMA", minval=1)\nslowLength = input.int(48, "Slow EMA", minval=2)\nfast = ta.ema(close, fastLength)\nslow = ta.ema(close, slowLength)\nplot(fast, "Fast", color=color.green)\nplot(slow, "Slow", color=color.red)\nif ta.crossover(fast, slow)\n    strategy.entry("Long", strategy.long)\nif ta.crossunder(fast, slow)\n    strategy.close("Long")`,
  },
  {
    id: "donchian-breakout",
    name: "Donchian Breakout Strategy",
    category: "Strategies",
    description: "Break the N-bar high to go long; exit on the N-bar low.",
    script: `${V5}\nstrategy("Donchian Breakout Strategy", overlay=true, initial_capital=10000)\nlength = input.int(20, "Channel Length", minval=2)\nexitLength = input.int(10, "Exit Length", minval=1)\nupper = ta.highest(high, length)[1]\nlower = ta.lowest(low, exitLength)[1]\nplot(upper, "Entry high", color=color.green)\nplot(lower, "Exit low", color=color.red)\nif high > upper\n    strategy.entry("Long", strategy.long)\nif low < lower\n    strategy.close("Long")`,
  },
  {
    id: "rsi-reversion",
    name: "RSI Mean Reversion Strategy",
    category: "Strategies",
    description: "Buy the oversold cross back above 30, exit on the 50 midline.",
    script: `${V5}\nstrategy("RSI Mean Reversion Strategy", overlay=true, initial_capital=10000)\nlength = input.int(14, "RSI Length", minval=1)\noversold = input.int(30, "Oversold", minval=1, maxval=50)\nexitLevel = input.int(50, "Exit level", minval=50, maxval=90)\nr = ta.rsi(close, length)\nif ta.crossover(r, oversold)\n    strategy.entry("Long", strategy.long)\nif ta.crossover(r, exitLevel)\n    strategy.close("Long")`,
  },
  {
    id: "supertrend-strategy",
    name: "Supertrend Strategy",
    category: "Strategies",
    description: "Ride the Supertrend in both directions, flipping on each close-through.",
    script: `${V5}\nstrategy("Supertrend Strategy", overlay=true, initial_capital=10000)\nfactor = input.float(3.0, "Factor", minval=0.5, step=0.1)\natrLength = input.int(10, "ATR Length", minval=1)\n[trend, direction] = ta.supertrend(factor, atrLength)\nplot(trend, "Supertrend", color=direction < 0 ? color.green : color.red, style=plot.style_linebr, linewidth=2)\nif direction < 0 and direction[1] >= 0\n    strategy.entry("Long", strategy.long)\nif direction > 0 and direction[1] <= 0\n    strategy.entry("Short", strategy.short)`,
  },
  {
    id: "macd-strategy",
    name: "MACD Strategy",
    category: "Strategies",
    description: "MACD line crossing its signal line, with an ATR stop and 2R target.",
    script: `${V5}\nstrategy("MACD Strategy", overlay=true, initial_capital=10000)\n[macdLine, signalLine, histogram] = ta.macd(close, 12, 26, 9)\natr = ta.atr(14)\nplot(macdLine, "MACD", color=color.blue)\nplot(signalLine, "Signal", color=color.orange)\nlongCondition = ta.crossover(macdLine, signalLine)\nshortCondition = ta.crossunder(macdLine, signalLine)\nif longCondition\n    strategy.entry("Long", strategy.long)\n    strategy.exit("Long exit", "Long", stop=close - atr * 2, limit=close + atr * 4)\nif shortCondition\n    strategy.entry("Short", strategy.short)\n    strategy.exit("Short exit", "Short", stop=close + atr * 2, limit=close - atr * 4)`,
  },
  {
    id: "bollinger-fade",
    name: "Bollinger Fade Strategy",
    category: "Strategies",
    description: "Buy closes back inside the lower band, sell the upper band reversal.",
    script: `${V5}\nstrategy("Bollinger Fade Strategy", overlay=true, initial_capital=10000)\nlength = input.int(20, "Length", minval=2)\nmult = input.float(2.0, "StdDev", minval=0.1, step=0.1)\n[middle, upper, lower] = ta.bb(close, length, mult)\nplot(middle, "Basis", color=color.orange)\nplot(upper, "Upper", color=color.new(color.blue, 40))\nplot(lower, "Lower", color=color.new(color.blue, 40))\nif ta.crossover(close, lower)\n    strategy.entry("Long", strategy.long)\nif ta.crossunder(close, middle)\n    strategy.close("Long")`,
  },
  {
    id: "atr-trailing",
    name: "ATR Trailing Strategy",
    category: "Strategies",
    description: "Trend entries with an ATR trailing stop protecting the position.",
    script: `${V5}\nstrategy("ATR Trailing Strategy", overlay=true, initial_capital=10000)\nfastLength = input.int(20, "Fast", minval=1)\nslowLength = input.int(50, "Slow", minval=2)\natrMult = input.float(2.5, "ATR Trail", minval=0.5, step=0.1)\nfast = ta.ema(close, fastLength)\nslow = ta.ema(close, slowLength)\natr = ta.atr(14)\nplot(fast, "Fast", color=color.green)\nplot(slow, "Slow", color=color.red)\nif ta.crossover(fast, slow)\n    strategy.entry("Long", strategy.long)\nif strategy.position_size > 0\n    strategy.exit("Trail", "Long", stop=close - atr * atrMult)\nif ta.crossunder(fast, slow)\n    strategy.close("Long")`,
  },
];

/** Case-insensitive search over the shelf: id, name, category and description. */
export function filterChartLibrary(query: string, library: readonly ChartLibraryEntry[] = CHART_LIBRARY): ChartLibraryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...library];
  return library.filter((entry) =>
    entry.name.toLowerCase().includes(q) ||
    entry.id.toLowerCase().includes(q) ||
    entry.category.toLowerCase().includes(q) ||
    entry.description.toLowerCase().includes(q));
}
