import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchChartBars = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetchChartBars };
});

import {
  binanceStreamUrl,
  binanceTickerUrl,
  changePercent,
  parseMiniTicker,
  parseTicker24h,
  quoteFromBars,
  startWatchQuotes,
  type WatchQuote,
} from "../watchlistQuotes";

/** A WebSocket stand-in the test drives by hand. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  url: string;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }
  close() { this.closed = true; }
  message(payload: unknown) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  drop() { this.onclose?.(); }
}

function miniTickerFrame(symbol: string, close: number, open: number, high = close + 1, low = open - 1) {
  return { stream: `${symbol.toLowerCase()}@miniTicker`, data: { e: "24hrMiniTicker", s: symbol, c: String(close), o: String(open), h: String(high), l: String(low) } };
}

beforeEach(() => {
  fetchChartBars.mockReset();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket as unknown as typeof WebSocket);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("quote maths and payloads", () => {
  it("computes the session change, tolerating bad input", () => {
    expect(changePercent(110, 100)).toBeCloseTo(10);
    expect(changePercent(90, 100)).toBeCloseTo(-10);
    expect(changePercent(100, 0)).toBeNull();
    expect(changePercent(Number.NaN, 100)).toBeNull();
  });

  it("builds the combined-stream and REST urls", () => {
    expect(binanceStreamUrl(["BTCUSDT", "ETHUSDT"])).toBe(
      "wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/ethusdt@miniTicker",
    );
    expect(binanceTickerUrl(["BTCUSDT"])).toContain('symbols=%5B%22BTCUSDT%22%5D');
  });

  it("parses a combined miniTicker frame into a live quote", () => {
    const quote = parseMiniTicker(miniTickerFrame("BTCUSDT", 110, 100, 115, 95));
    expect(quote).toMatchObject({
      ticker: "BTCUSDT",
      price: 110,
      high: 115,
      low: 95,
      source: "binance",
      live: true,
    });
    expect(quote!.changePct).toBeCloseTo(10);
    expect(parseMiniTicker({ data: { s: "X", c: "0", o: "1" } })).toBeNull();
    expect(parseMiniTicker("nonsense")).toBeNull();
  });

  it("parses a ticker/24hr REST row", () => {
    const quote = parseTicker24h({ symbol: "ETHUSDT", lastPrice: "2020", openPrice: "2000", highPrice: "2050", lowPrice: "1950" });
    expect(quote).toMatchObject({ ticker: "ETHUSDT", price: 2020, live: false, source: "binance" });
    expect(quote!.changePct).toBeCloseTo(1);
  });

  it("derives a gateway quote from the last two daily bars", () => {
    const quote = quoteFromBars("AAPL", [
      { close: 100, high: 101, low: 99 },
      { close: 105, high: 106, low: 101 },
    ]);
    expect(quote).toMatchObject({ ticker: "AAPL", price: 105, high: 106, low: 101, source: "gateway" });
    expect(quote!.changePct).toBeCloseTo(5);
    expect(quoteFromBars("AAPL", [{ close: 100 }])?.changePct).toBeNull();
    expect(quoteFromBars("AAPL", [])).toBeNull();
  });
});

describe("startWatchQuotes", () => {
  it("reports socket ticks as live and stops polling once data arrives", async () => {
    const quotes: WatchQuote[] = [];
    const statuses: string[] = [];
    const stop = startWatchQuotes(
      [{ ticker: "BTCUSDT", type: "crypto", description: "Bitcoin" }],
      { onQuote: (quote) => quotes.push(quote), onStatus: (status) => statuses.push(status) },
    );
    const socket = FakeSocket.instances[0];
    expect(socket.url).toContain("btcusdt@miniTicker");

    socket.message(miniTickerFrame("BTCUSDT", 110, 100));
    expect(quotes.at(-1)).toMatchObject({ ticker: "BTCUSDT", price: 110, live: true });
    expect(statuses.at(-1)).toBe("live");

    // Polling is cancelled after the socket delivers; a manual frame keeps working.
    socket.message(miniTickerFrame("BTCUSDT", 111, 100));
    expect(quotes.at(-1)!.price).toBe(111);
    stop();
    expect(socket.closed).toBe(true);
  });

  it("falls back to the REST poll when the socket closes", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ symbol: "BTCUSDT", lastPrice: "101", openPrice: "100", highPrice: "102", lowPrice: "99" }],
    });
    vi.stubGlobal("fetch", fetchMock);
    const quotes: WatchQuote[] = [];
    const statuses: string[] = [];
    const stop = startWatchQuotes(
      [{ ticker: "BTCUSDT", type: "crypto", description: "Bitcoin" }],
      { onQuote: (quote) => quotes.push(quote), onStatus: (status) => statuses.push(status) },
    );
    FakeSocket.instances[0].drop();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(fetchMock).toHaveBeenCalled();
    expect(quotes.some((quote) => quote.price === 101)).toBe(true);
    expect(statuses).toContain("polling");
    stop();
  });

  it("polls the gateway for non-crypto rows", async () => {
    fetchChartBars.mockResolvedValue({
      bars: [
        { time: 1, open: 100, high: 101, low: 99, close: 100 },
        { time: 2, open: 100, high: 108, low: 100, close: 106 },
      ],
    });
    const quotes: WatchQuote[] = [];
    const statuses: string[] = [];
    const stop = startWatchQuotes(
      [{ ticker: "AAPL", type: "stock", description: "Apple" }],
      { onQuote: (quote) => quotes.push(quote), onStatus: (status) => statuses.push(status) },
    );
    await vi.advanceTimersByTimeAsync(10);
    expect(fetchChartBars).toHaveBeenCalledWith(expect.objectContaining({ symbol: "AAPL", interval: "1D" }));
    expect(quotes.at(-1)).toMatchObject({ ticker: "AAPL", price: 106, source: "gateway" });
    expect(statuses).toContain("delayed");
    stop();
  });

  it("opens one socket for every crypto row and none for equities", () => {
    startWatchQuotes(
      [
        { ticker: "BTCUSDT", type: "crypto", description: "Bitcoin" },
        { ticker: "ETHUSDT", type: "crypto", description: "Ether" },
        { ticker: "AAPL", type: "stock", description: "Apple" },
      ],
      { onQuote: () => {} },
    );
    expect(FakeSocket.instances).toHaveLength(1);
    expect(FakeSocket.instances[0].url).toContain("btcusdt@miniTicker/ethusdt@miniTicker");
  });
});
