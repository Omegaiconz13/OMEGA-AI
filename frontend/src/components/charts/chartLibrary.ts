export interface ChartLibraryEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  script: string;
}

/** Small, editable Pine examples; links to LuxAlgo for the full, attributed library. */
export const CHART_LIBRARY: ChartLibraryEntry[] = [
  {
    id: "sma",
    name: "Simple Moving Average",
    category: "Trend",
    description: "Smooth price over a chosen lookback period.",
    script: `//@version=5\nindicator("Simple Moving Average", overlay=true)\nlength = input.int(20, "Length")\nplot(ta.sma(close, length), "SMA")`,
  },
  {
    id: "ema",
    name: "Exponential Moving Average",
    category: "Trend",
    description: "A moving average weighted toward recent prices.",
    script: `//@version=5\nindicator("Exponential Moving Average", overlay=true)\nlength = input.int(20, "Length")\nplot(ta.ema(close, length), "EMA")`,
  },
  {
    id: "rsi",
    name: "Relative Strength Index (RSI)",
    category: "Momentum",
    description: "Momentum oscillator on a 0–100 scale.",
    script: `//@version=5\nindicator("Relative Strength Index")\nlength = input.int(14, "Length")\nplot(ta.rsi(close, length), "RSI")\nhline(70)\nhline(30)`,
  },
  {
    id: "macd",
    name: "MACD",
    category: "Momentum",
    description: "Compare fast and slow averages with a signal line.",
    script: `//@version=5\nindicator("MACD")\n[macdLine, signalLine, histogram] = ta.macd(close, 12, 26, 9)\nplot(macdLine, "MACD")\nplot(signalLine, "Signal")\nplot(histogram, "Histogram", style=plot.style_histogram)`,
  },
  {
    id: "bollinger",
    name: "Bollinger Bands",
    category: "Volatility",
    description: "A moving average with volatility-based outer bands.",
    script: `//@version=5\nindicator("Bollinger Bands", overlay=true)\nlength = input.int(20, "Length")\nmult = input.float(2.0, "Deviation")\nbasis = ta.sma(close, length)\nspread = ta.stdev(close, length) * mult\nplot(basis, "Basis")\nplot(basis + spread, "Upper")\nplot(basis - spread, "Lower")`,
  },
  {
    id: "atr",
    name: "Average True Range",
    category: "Volatility",
    description: "Measure recent range and volatility.",
    script: `//@version=5\nindicator("Average True Range")\nlength = input.int(14, "Length")\nplot(ta.atr(length), "ATR")`,
  },
];

export function filterChartLibrary(query: string, entries = CHART_LIBRARY): ChartLibraryEntry[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return entries;
  return entries.filter((entry) =>
    `${entry.name} ${entry.category} ${entry.description}`.toLocaleLowerCase().includes(normalized),
  );
}
