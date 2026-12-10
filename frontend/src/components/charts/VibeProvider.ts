import { DataUnavailableError, type DataProvider, type SymbolDescriptor, type SymbolInfo } from "@luxalgo/vela";
import { ApiError, fetchChartBars } from "@/lib/api";
import { SYMBOL_CATALOG as FULL_CATALOG, symbolRow } from "./symbols";

export { SYMBOL_CATALOG } from "./symbols";

/**
 * Catalog rows this gateway serves. Crypto (``type: "crypto"``) is left to
 * the Binance provider, which streams it live: if this static index also
 * claimed those tickers it would win the race to resolve ``BTCUSDT`` on the
 * first paint simply by answering synchronously.
 */
const GATEWAY_CATALOG = FULL_CATALOG.filter((row) => row.type !== "crypto");

/**
 * Bridges Vela's provider port to the app's own `/charts/bars` gateway, so the
 * chart workspace can fetch any symbol the backend serves (auto source
 * fallback, provenance and API keys all stay server-side).
 *
 * Vela timeframes use the uppercase canonical form — bare minutes (`'60'`),
 * `'1D'`, `'W'`, `'1M'` — mapped onto the gateway's interval keys.
 */
export const VELA_TIMEFRAMES = ["1", "5", "15", "30", "60", "240", "1D", "W", "1M"] as const;

const TF_TO_INTERVAL: Record<string, string> = {
  "1": "1m",
  "5": "5m",
  "15": "15m",
  "30": "30m",
  "60": "1H",
  "240": "4H",
  "1D": "1D",
  D: "1D",
  W: "1W",
  "1M": "1M",
  M: "1M",
};

export function velaTimeframeToInterval(timeframe: string): string {
  return TF_TO_INTERVAL[timeframe] ?? "1D";
}

const INTERVAL_TO_TF: Record<string, string> = {
  "1m": "1",
  "5m": "5",
  "15m": "15",
  "30m": "30",
  "1H": "60",
  "4H": "240",
  "1D": "1D",
  "1W": "W",
  "1M": "1M",
};

export function intervalToVelaTimeframe(interval: string): string {
  return INTERVAL_TO_TF[interval] ?? "1D";
}

const TF_MS: Record<string, number> = {
  "1": 60_000,
  "5": 300_000,
  "15": 900_000,
  "30": 1_800_000,
  "60": 3_600_000,
  "240": 14_400_000,
  "1D": 86_400_000,
  W: 604_800_000,
  "1M": 2_592_000_000,
};

const MAX_BARS = 5000;

/**
 * Largest number of bars one gateway request may ask for.
 *
 * The gateway gives every source a few seconds; a source that has to page
 * through a long history can blow that budget and come back empty, which
 * reads as "this symbol has no data". Asking for a bounded window keeps the
 * first paint cheap — Vela asks for more history again when the user
 * scrolls left.
 */
const MAX_REQUEST_BARS: Record<string, number> = {
  "1": 600,
  "5": 600,
  "15": 600,
  "30": 600,
  "60": 500,
  "240": 400,
  "1D": 400,
  W: 350,
  "1M": 350,
};

/** How long a fetched window may be reused before the gateway is asked again. */
const CACHE_TTL_MS = 10_000;

/**
 * A failed fetch is worth one more attempt when the gateway said the SOURCES
 * failed (capacity, deadline, transport) rather than that the symbol has no
 * data. The chart polls every few seconds; a retry on a saturated gateway
 * turns an empty pane into a chart.
 */
const TRANSIENT_FAILURE = /fetch_failed|capacity|deadline|timeout|network|busy|cooldown/i;

function isTransientFailure(error: unknown): boolean {
  if (error instanceof ApiError) {
    return TRANSIENT_FAILURE.test(error.message) || TRANSIENT_FAILURE.test(error.code ?? "");
  }
  return false;
}

const RETRY_DELAY_MS = 700;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };
type CacheEntry = { bars: Bar[]; earliest: number; latest: number; at: number };

/**
 * Fetched windows, keyed by symbol and timeframe.
 *
 * A live chart polls the gateway every few seconds for the same window. Each
 * poll is a full source fetch, and enough of them saturate the gateway's
 * source capacity — the requests then fail and the chart empties. Caching the
 * window for a few seconds keeps the chart live while the gateway sees a
 * fraction of the traffic.
 */
const windowCache = new Map<string, CacheEntry>();

/** Drop every cached window (used by tests and by a source switch). */
export function resetVibeWindowCache(): void {
  windowCache.clear();
}

function isoDate(value: number): string {
  return new Date(value).toISOString().slice(0, 10);
}

/**
 * `NASDAQ:AAPL` (or any `VENUE:SYMBOL`) → `AAPL`; bare tickers pass through.
 * The gateway speaks bare tickers; Vela speaks venue-prefixed ones.
 */
export function gatewayTicker(ticker: string): string {
  const colon = ticker.lastIndexOf(":");
  return colon >= 0 ? ticker.slice(colon + 1) : ticker;
}

export class VibeProvider implements DataProvider {
  /** Symbols the page booted with; appended to the enumerated index. */
  private readonly extraSymbols: string[];

  constructor(extraSymbols: string[] = []) {
    this.extraSymbols = extraSymbols;
  }
  async getBars(ticker: string, timeframe: string, range: { from?: number; to?: number; limit?: number }) {
    const symbol = gatewayTicker(ticker);
    const interval = TF_TO_INTERVAL[timeframe];
    if (!interval) {
      throw new DataUnavailableError({
        reason: "timeframe",
        symbol: ticker,
        timeframe,
        finest: "1",
        default: "1D",
      });
    }
    const stepMs = TF_MS[timeframe] ?? 86_400_000;
    const cap = Math.min(MAX_REQUEST_BARS[timeframe] ?? 400, MAX_BARS);
    const wanted = Math.min(Math.max(range.limit ?? cap, 1), cap);

    // The window the chart asked for, bounded to what one request can serve.
    const to = range.to ?? Date.now();
    const requestedFrom = range.from ?? to - cap * stepMs;
    const from = Math.max(requestedFrom, to - cap * stepMs);

    const key = `${symbol}|${timeframe}`;
    const cached = windowCache.get(key);
    const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS;
    const inWindow = (bars: Bar[]) => bars.filter((bar) => bar.time >= from && bar.time <= to).slice(-wanted);
    // A cached window answers a poll only when it covers the span that was
    // asked for; a request for older history needs the gateway.
    if (fresh && cached.earliest <= from && cached.latest >= to) {
      return inWindow(cached.bars);
    }

    let response;
    try {
      response = await this.fetchWindow(symbol, interval, from, to, cap);
    } catch (error) {
      // The gateway answers 404 when a source chain has no bars in the window
      // (weekends, quiet sessions, a rate-limited source). The feed reads a
      // thrown error as a failed fetch and logs it every poll; an empty
      // answer is the quieter, equivalent outcome for that poll.
      if (error instanceof ApiError && error.status === 404) {
        // Keep the last good window on screen rather than emptying the chart
        // because one poll failed.
        const stale = cached ? inWindow(cached.bars) : [];
        return stale;
      }
      throw error;
    }
    // The gateway returns bars keyed by its own resolution; shape them for
    // Vela (epoch-ms open times, ascending, deduped — the feed re-checks).
    const bars = response.bars.map((bar) => ({
      time: bar.time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      ...(bar.volume !== undefined ? { volume: bar.volume } : {}),
    }));
    const ordered = bars.sort((a, b) => a.time - b.time);

    // Merge into the cached window so a later request for a wider span can be
    // answered from what we already hold.
    const merged = new Map<number, Bar>();
    for (const bar of cached?.bars ?? []) merged.set(bar.time, bar);
    for (const bar of ordered) merged.set(bar.time, bar);
    const all = [...merged.values()].sort((a, b) => a.time - b.time);
    if (all.length) {
      windowCache.set(key, {
        bars: all,
        earliest: all[0].time,
        latest: all[all.length - 1].time,
        at: Date.now(),
      });
    }

    return ordered.filter((bar) => bar.time >= from && bar.time <= to).slice(-wanted);
  }

  async listSymbols(): Promise<SymbolDescriptor[]> {
    // The symbol the page booted with may sit outside the static catalog
    // (a deep link to any ticker the gateway serves); make sure it resolves.
    const known = new Set(FULL_CATALOG.map((row) => row.ticker.toUpperCase()));
    const extras = this.extraSymbols
      .filter((raw) => raw && !known.has(gatewayTicker(raw).toUpperCase()))
      .map((raw) => symbolRow(gatewayTicker(raw)) as SymbolDescriptor);
    return [...GATEWAY_CATALOG, ...extras];
  }

  /** One gateway read, with a single retry for a transient source failure. */
  private async fetchWindow(
    ticker: string,
    interval: string,
    from: number,
    to: number,
    cap: number,
  ) {
    const query = {
      symbol: ticker,
      start: isoDate(from),
      end: isoDate(to),
      interval,
      source: "auto",
      maxBars: cap,
    };
    try {
      return await fetchChartBars(query);
    } catch (error) {
      if (!isTransientFailure(error)) throw error;
      await sleep(RETRY_DELAY_MS);
      return await fetchChartBars(query);
    }
  }

  async getSymbolInfo(ticker: string): Promise<SymbolInfo> {
    return {
      ticker: gatewayTicker(ticker),
      timeframes: { finest: "1", default: "1D", list: [...VELA_TIMEFRAMES] },
    };
  }

  info() {
    return {
      name: "Vibe",
      displayName: "Omega AI",
      supportedTimeframes: [...VELA_TIMEFRAMES],
      capabilities: { enumerate: true, stream: false, symbolInfo: true },
    };
  }
}
