import { fetchChartBars } from "@/lib/api";
import { isCryptoTicker, type WatchItem } from "./watchlistData";

/**
 * Live quotes for the watchlist.
 *
 * Crypto comes from Binance's combined `miniTicker` stream (one socket for the
 * whole list, every trade batch) with a REST `ticker/24hr` poll as both the
 * first paint and the fallback when a socket is blocked — the same shape the
 * chart's provider uses. Everything else is polled through the app's own
 * `/charts/bars` gateway on daily bars, so stocks, ETFs, indices and FX get a
 * last price and a session change without any vendor key in the browser.
 */
export interface WatchQuote {
  ticker: string;
  price: number;
  /** Percent change against the previous close / 24h open. */
  changePct: number | null;
  /** Day high/low, for the row's range bar. */
  high?: number;
  low?: number;
  source: "binance" | "gateway";
  /** True when the value arrived from a live socket rather than a poll. */
  live: boolean;
  at: number;
}

export type WatchStatus = "live" | "polling" | "delayed" | "offline";

export interface WatchQuoteHandlers {
  onQuote: (quote: WatchQuote) => void;
  onStatus?: (status: WatchStatus) => void;
  onError?: (message: string) => void;
}

const BINANCE_REST = "https://api.binance.com/api/v3";
const BINANCE_WS = "wss://stream.binance.com:9443";
/** How often the REST fallback refreshes while the socket is silent. */
const CRYPTO_POLL_MS = 15_000;
/** One gateway poll per watchlist pass; daily bars change slowly. */
const GATEWAY_POLL_MS = 60_000;

export function changePercent(last: number, reference: number): number | null {
  if (!Number.isFinite(last) || !Number.isFinite(reference) || reference === 0) return null;
  return ((last - reference) / reference) * 100;
}

/** `BTCUSDT` → `btcusdt@miniTicker`; the combined-stream path form. */
export function binanceStreamUrl(tickers: string[]): string {
  const streams = tickers.map((ticker) => `${ticker.toLowerCase()}@miniTicker`).join("/");
  return `${BINANCE_WS}/stream?streams=${streams}`;
}

export function binanceTickerUrl(tickers: string[]): string {
  return `${BINANCE_REST}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(tickers))}`;
}

/** One combined-stream frame → a quote; null for frames we do not speak. */
export function parseMiniTicker(payload: unknown): WatchQuote | null {
  const data = (payload as { data?: unknown })?.data ?? payload;
  const row = data as Record<string, unknown> | null;
  if (!row || typeof row !== "object") return null;
  const ticker = typeof row.s === "string" ? row.s.toUpperCase() : "";
  const price = Number(row.c);
  const open = Number(row.o);
  if (!ticker || !Number.isFinite(price) || price <= 0) return null;
  return {
    ticker,
    price,
    changePct: changePercent(price, open),
    ...(Number.isFinite(Number(row.h)) ? { high: Number(row.h) } : {}),
    ...(Number.isFinite(Number(row.l)) ? { low: Number(row.l) } : {}),
    source: "binance",
    live: true,
    at: Date.now(),
  };
}

/** One `ticker/24hr` REST row → a quote. */
export function parseTicker24h(payload: unknown): WatchQuote | null {
  const row = payload as Record<string, unknown> | null;
  if (!row || typeof row !== "object") return null;
  const ticker = typeof row.symbol === "string" ? row.symbol.toUpperCase() : "";
  const price = Number(row.lastPrice);
  const open = Number(row.openPrice);
  if (!ticker || !Number.isFinite(price) || price <= 0) return null;
  return {
    ticker,
    price,
    changePct: changePercent(price, open),
    ...(Number.isFinite(Number(row.highPrice)) ? { high: Number(row.highPrice) } : {}),
    ...(Number.isFinite(Number(row.lowPrice)) ? { low: Number(row.lowPrice) } : {}),
    source: "binance",
    live: false,
    at: Date.now(),
  };
}

/** A gateway daily-bars pair → the last price and the session change. */
export function quoteFromBars(
  ticker: string,
  bars: { close: number; high?: number; low?: number }[],
): WatchQuote | null {
  if (!bars.length) return null;
  const last = bars[bars.length - 1];
  const previous = bars.length > 1 ? bars[bars.length - 2] : null;
  if (!Number.isFinite(last.close)) return null;
  return {
    ticker: ticker.toUpperCase(),
    price: last.close,
    changePct: previous ? changePercent(last.close, previous.close) : null,
    ...(last.high !== undefined && Number.isFinite(last.high) ? { high: last.high } : {}),
    ...(last.low !== undefined && Number.isFinite(last.low) ? { low: last.low } : {}),
    source: "gateway",
    live: false,
    at: Date.now(),
  };
}

function isoDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

async function fetchBinanceRest(tickers: string[]): Promise<WatchQuote[]> {
  const response = await fetch(binanceTickerUrl(tickers), { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`ticker ${response.status}`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) return [];
  return rows.map(parseTicker24h).filter((row): row is WatchQuote => row !== null);
}

async function fetchGatewayQuote(ticker: string): Promise<WatchQuote | null> {
  const response = await fetchChartBars({
    symbol: ticker,
    // Two closed daily bars: the latest close and the one it is measured against.
    start: isoDate(-20),
    end: isoDate(1),
    interval: "1D",
    source: "auto",
    maxBars: 3,
  });
  return quoteFromBars(ticker, response.bars);
}

/** Crypto: one combined socket, with a REST poll that seeds and rescues it. */
function watchCrypto(tickers: string[], handlers: WatchQuoteHandlers): () => void {
  let stopped = false;
  let socket: WebSocket | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retry = 0;
  let delivered = false;

  const pollOnce = async () => {
    try {
      for (const quote of await fetchBinanceRest(tickers)) handlers.onQuote(quote);
      if (!delivered && !stopped) handlers.onStatus?.("polling");
    } catch (error) {
      if (!delivered && !stopped) handlers.onStatus?.("offline");
      handlers.onError?.(error instanceof Error ? error.message : String(error));
    }
  };
  const startPolling = () => {
    if (pollTimer) return;
    void pollOnce();
    pollTimer = setInterval(() => { void pollOnce(); }, CRYPTO_POLL_MS);
  };
  const stopPolling = () => {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  };

  const connect = () => {
    if (stopped || typeof WebSocket === "undefined") return;
    let next: WebSocket;
    try {
      next = new WebSocket(binanceStreamUrl(tickers));
    } catch {
      return;
    }
    socket = next;
    next.onmessage = (event) => {
      try {
        const quote = parseMiniTicker(JSON.parse(String(event.data)));
        if (!quote) return;
        handlers.onQuote(quote);
        if (!delivered) {
          delivered = true;
          stopPolling();
        }
        handlers.onStatus?.("live");
      } catch {
        // A malformed frame is not fatal; the next one may be fine.
      }
    };
    next.onclose = () => {
      socket = null;
      if (stopped) return;
      delivered = false;
      handlers.onStatus?.("polling");
      startPolling();
      const delay = Math.min(30_000, 1_000 * 2 ** retry++);
      retryTimer = setTimeout(connect, delay);
    };
    next.onerror = () => {
      // `onclose` follows and owns the fallback; keeping this quiet avoids
      // double-scheduling a reconnect.
    };
  };

  startPolling();
  connect();
  return () => {
    stopped = true;
    stopPolling();
    if (retryTimer) clearTimeout(retryTimer);
    socket?.close();
    socket = null;
  };
}

/** Stocks, ETFs, indices and FX: daily bars through the app's gateway. */
function watchGateway(items: WatchItem[], handlers: WatchQuoteHandlers): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  handlers.onStatus?.("delayed");

  const pass = async (): Promise<void> => {
    let any = false;
    // Three at a time keeps the gateway's source budget intact.
    for (let index = 0; index < items.length && !stopped; index += 3) {
      const batch = items.slice(index, index + 3);
      const settled = await Promise.allSettled(batch.map((item) => fetchGatewayQuote(item.ticker)));
      for (const result of settled) {
        if (result.status === "fulfilled" && result.value) {
          handlers.onQuote(result.value);
          any = true;
        }
      }
    }
    if (!stopped) handlers.onStatus?.(any ? "delayed" : "offline");
  };

  void pass();
  timer = setInterval(() => { void pass(); }, GATEWAY_POLL_MS);
  return () => {
    stopped = true;
    if (timer) clearInterval(timer);
  };
}

/**
 * Start quoting a watchlist. Returns the unsubscribe: closing the socket,
 * cancelling every poll and every pending reconnect.
 */
export function startWatchQuotes(items: WatchItem[], handlers: WatchQuoteHandlers): () => void {
  const crypto = items.filter((item) => isCryptoTicker(item.ticker, item.type));
  const others = items.filter((item) => !isCryptoTicker(item.ticker, item.type));
  const stops: (() => void)[] = [];
  if (crypto.length) stops.push(watchCrypto(crypto.map((item) => item.ticker), handlers));
  if (others.length) stops.push(watchGateway(others, handlers));
  return () => stops.forEach((stop) => stop());
}
