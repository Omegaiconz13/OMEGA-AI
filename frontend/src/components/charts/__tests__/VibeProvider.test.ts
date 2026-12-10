import { describe, expect, it, vi, beforeEach } from "vitest";
import { ApiError } from "@/lib/api";
import { VibeProvider, resetVibeWindowCache } from "../VibeProvider";
import { BinanceCryptoProvider, normalizeCryptoTimeframe } from "../BinanceCryptoProvider";

const fetchChartBars = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetchChartBars };
});

function bar(time: number, close = 100) {
  return { time, open: close, high: close, low: close, close, volume: 1 };
}

const DAY = 86_400_000;

beforeEach(() => {
  fetchChartBars.mockReset();
  resetVibeWindowCache();
  vi.useRealTimers();
});

describe("VibeProvider.getBars", () => {
  it("bounds one request to a window the gateway can serve and asks for the newest bars", async () => {
    const now = Date.UTC(2026, 10, 29);
    vi.setSystemTime(now);
    fetchChartBars.mockResolvedValue({
      symbol: "BTCUSDT",
      interval: "1D",
      source_requested: "auto",
      start: "2026-01-01",
      end: "2026-11-29",
      bars: [bar(now - DAY), bar(now)],
      truncated: false,
      skipped_rows: 0,
      provenance: {},
    });

    const provider = new VibeProvider();
    // A chart asking for two years of daily bars still gets a bounded window.
    await provider.getBars("BTCUSDT", "1D", { from: now - 730 * DAY, to: now });

    const query = fetchChartBars.mock.calls[0][0];
    expect(query.maxBars).toBeLessThanOrEqual(400);
    const start = Date.parse(query.start);
    const end = Date.parse(query.end);
    expect(end - start).toBeLessThanOrEqual(400 * DAY);
  });

  it("serves a repeated poll from the cache instead of hitting the gateway again", async () => {
    const now = Date.UTC(2026, 10, 29);
    vi.setSystemTime(now);
    fetchChartBars.mockResolvedValue({
      symbol: "BTCUSDT",
      interval: "5m",
      source_requested: "auto",
      start: "2026-11-28",
      end: "2026-11-29",
      bars: [bar(now - 300_000), bar(now)],
      truncated: false,
      skipped_rows: 0,
      provenance: {},
    });

    const provider = new VibeProvider();
    const range = { from: now - 300_000, to: now };
    const first = await provider.getBars("BTCUSDT", "5", range);
    const second = await provider.getBars("BTCUSDT", "5", range);

    expect(fetchChartBars).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(second.length).toBeGreaterThan(0);
  });

  it("keeps the last good window when a later poll finds no data", async () => {
    const now = Date.UTC(2026, 10, 29);
    vi.setSystemTime(now);
    fetchChartBars.mockResolvedValueOnce({
      symbol: "BTCUSDT",
      interval: "1D",
      source_requested: "auto",
      start: "2026-11-28",
      end: "2026-11-29",
      bars: [bar(now - DAY), bar(now)],
      truncated: false,
      skipped_rows: 0,
      provenance: {},
    });
    fetchChartBars.mockRejectedValueOnce(new ApiError("No bars", 404));

    const provider = new VibeProvider();
    const range = { from: now - 2 * DAY, to: now };
    const first = await provider.getBars("BTCUSDT", "1D", range);
    expect(first.length).toBe(2);

    vi.setSystemTime(now + 60_000);
    const second = await provider.getBars("BTCUSDT", "1D", range);
    expect(second.length).toBe(2);
    expect(second[second.length - 1].close).toBe(100);
  });
});

describe("provider routing for crypto", () => {
  it("keeps crypto out of the gateway's symbol index so Binance resolves it", async () => {
    const provider = new VibeProvider(["BTCUSDT"]);
    const tickers = (await provider.listSymbols()).map((row) => row.ticker);
    expect(tickers).toContain("AAPL");
    expect(tickers).not.toContain("BTCUSDT");
    expect(tickers).not.toContain("ETHUSDT");
  });

  it("answers the crypto catalog synchronously, venue-prefixed for Binance", async () => {
    const provider = new BinanceCryptoProvider();
    const rows = await provider.listSymbols();
    const btc = rows.find((row) => row.ticker === "BTCUSDT");
    expect(btc).toMatchObject({ type: "crypto", prefix: "BINANCE" });
    expect(rows.every((row) => row.type === "crypto")).toBe(true);
  });

  it("serves bars and a live stream from the bundled Binance provider", () => {
    const info = new BinanceCryptoProvider().info();
    expect(info.displayName).toBe("Binance");
    expect(info.capabilities?.stream).toBe(true);
  });
});

describe("Binance timeframe codes", () => {
  it("sends the canonical month as the provider's month code, not a minute", () => {
    expect(normalizeCryptoTimeframe("1M")).toBe("M");
    expect(normalizeCryptoTimeframe("M")).toBe("M");
    expect(normalizeCryptoTimeframe("1")).toBe("1");
    expect(normalizeCryptoTimeframe("1D")).toBe("1D");
    expect(normalizeCryptoTimeframe("W")).toBe("W");
  });
});
