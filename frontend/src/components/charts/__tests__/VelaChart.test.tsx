import { act, render } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ created: [] as any[] }));

vi.mock("@luxalgo/vela/workspace", () => ({
  VelaWorkspace: class {
    opts: unknown;
    active = {
      symbol: "AAPL",
      requestedTimeframe: "1D",
      setSymbol: vi.fn(),
      setTimeframe: vi.fn(),
      chart: { renderer: { get: vi.fn(() => false), set: vi.fn() } },
    };
    handlers: Record<string, ((payload: unknown) => void)[]> = {};
    constructor(_host: unknown, opts: unknown) {
      this.opts = opts;
      state.created.push(this);
    }
    on(event: string, handler: (payload: unknown) => void) {
      (this.handlers[event] ??= []).push(handler);
      return () => {};
    }
    setTheme = vi.fn();
    setLocale = vi.fn();
    destroy = vi.fn();
    emit(event: string, payload: unknown) {
      for (const handler of this.handlers[event] ?? []) handler(payload);
    }
  },
}));

vi.mock("@luxalgo/vela-pinets", () => ({ PineWorkerEngine: class {} }));
vi.mock("@luxalgo/vela/plugin", () => ({
  registerLocale: vi.fn(),
  registerSidePanel: vi.fn(),
  unregisterSidePanel: vi.fn(),
  registerWidgetAction: vi.fn(),
  unregisterWidgetAction: vi.fn(),
}));
vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: vi.fn() }));
vi.mock("../VelaWatchlistPanel", () => ({
  ensureWatchlistPanel: vi.fn(),
  removeWatchlistPanel: vi.fn(),
  setWatchlistPick: vi.fn(),
  setWatchlistCurrentSymbol: vi.fn(),
}));

import { VelaChart, velaSymbolTicker } from "../VelaChart";
import { ensureWatchlistPanel, setWatchlistPick } from "../VelaWatchlistPanel";

function renderChart(overrides: Partial<Parameters<typeof VelaChart>[0]> = {}) {
  const props = {
    symbol: "AAPL",
    interval: "1D",
    dark: true,
    locale: "en",
    direction: "ltr" as const,
    ...overrides,
  };
  return render(<VelaChart {...props} />);
}

beforeEach(() => {
  state.created.length = 0;
});

describe("VelaChart workspace wrapper", () => {
  it("boots a single-cell workspace wired to the app provider and Pine engine", () => {
    renderChart();
    expect(state.created).toHaveLength(1);
    const ws = state.created[0];
    expect(ws.opts).toMatchObject({
      layout: "1",
      symbol: "AAPL",
      timeframe: "1D",
      live: true,
      persist: true,
      sync: { crosshair: true, timeframe: true },
      sidebar: {
        top: ["panels"],
        bottom: ["objects", "dataWindow"],
      },
      timezone: "exchange",
      theme: "dark",
    });
    expect(ws.opts.topbar).toEqual({
      left: ["symbol", "compare", "timeframes", "style", "layout", "indicators", "undo-redo"],
      right: ["actions", "alerts", "panels", "screenshot", "fullscreen"],
    });
    // Binance is registered first so bare crypto tickers route to the live venue.
    expect(typeof ws.opts.providers.binance).toBe("function");
    expect(ws.opts.providers.binance()).toBeInstanceOf(Object);
    expect(typeof ws.opts.providers.vibe).toBe("function");
    expect(ws.opts.providers.vibe()).toBeInstanceOf(Object);
    expect(typeof ws.opts.engines.pine).toBe("function");
    expect(ws.opts.timeframes).toContain("240");
    expect(ensureWatchlistPanel).toHaveBeenCalled();
    expect(typeof setWatchlistPick).toBe("function");
  });

  it("enables Vela's built-in candle-close countdown", () => {
    renderChart();
    expect(state.created[0].active.chart.renderer.set).toHaveBeenCalledWith("countdown", true);
  });

  it("swaps the market in place when the URL navigation changes it", () => {
    const { rerender } = renderChart();
    rerender(<VelaChart symbol="MSFT" interval="1H" dark={true} locale="en" direction="ltr" />);
    const ws = state.created[0];
    expect(ws.active.setSymbol).toHaveBeenCalledWith("MSFT");
    expect(ws.active.setTimeframe).toHaveBeenCalledWith("60");
  });

  it("reports workspace chrome changes back with app interval keys", () => {
    const onMarketChange = vi.fn();
    renderChart({ onMarketChange });
    const ws = state.created[0];
    ws.active.symbol = "HKEX:0700.HK";
    ws.active.requestedTimeframe = "W";
    act(() => ws.emit("state:changed", {}));
    expect(onMarketChange).toHaveBeenCalledWith("0700.HK", "1W");
  });

  it("suppresses the echo of a market the page itself pushed", () => {
    const onMarketChange = vi.fn();
    renderChart({ onMarketChange });
    const ws = state.created[0];
    // Same market the page booted with: no URL rewrite, no feedback loop.
    act(() => ws.emit("state:changed", {}));
    expect(onMarketChange).not.toHaveBeenCalled();
  });

  it("does not stomp a workspace switch that is already in flight", () => {
    const onMarketChange = vi.fn();
    const { rerender } = renderChart({ onMarketChange });
    const ws = state.created[0];
    // The page navigates to 1H; the push lands.
    rerender(<VelaChart symbol="AAPL" interval="1H" dark={true} locale="en" direction="ltr" onMarketChange={onMarketChange} />);
    expect(ws.active.setTimeframe).toHaveBeenCalledWith("60");
    // A state save that raced the switch still reports the outgoing 1D…
    ws.active.requestedTimeframe = "1D";
    act(() => ws.emit("state:changed", {}));
    expect(onMarketChange).toHaveBeenCalledWith("AAPL", "1D");
    // …and the URL it rewrites must not push 1D back into the workspace.
    rerender(<VelaChart symbol="AAPL" interval="1D" dark={true} locale="en" direction="ltr" onMarketChange={onMarketChange} />);
    expect(ws.active.setTimeframe).toHaveBeenCalledTimes(1);
  });

  it("switches the theme live without rebuilding the workspace", () => {
    const { rerender } = renderChart({ dark: true });
    rerender(<VelaChart symbol="AAPL" interval="1D" dark={false} locale="en" direction="ltr" />);
    expect(state.created[0].setTheme).toHaveBeenCalledWith("light");
    expect(state.created).toHaveLength(1);
  });

  it("destroys the workspace on unmount", () => {
    const { unmount } = renderChart();
    unmount();
    expect(state.created[0].destroy).toHaveBeenCalled();
  });

  it("hands watchlist picks to the active cell", async () => {
    const picks = await vi.importMock<typeof import("../VelaWatchlistPanel")>("../VelaWatchlistPanel");
    renderChart();
    const pick = vi.mocked(picks.setWatchlistPick).mock.calls.at(-1)?.[0];
    expect(typeof pick).toBe("function");
    const ws = state.created[0];
    pick!("0700.HK");
    expect(ws.active.setSymbol).toHaveBeenCalledWith("0700.HK");
  });

  it("reduces any prefixed symbol to the gateway ticker", () => {
    expect(velaSymbolTicker("VIBE:AAPL")).toBe("AAPL");
    expect(velaSymbolTicker("NASDAQ:AAPL")).toBe("AAPL");
    expect(velaSymbolTicker("CRYPTO:BTCUSDT")).toBe("BTCUSDT");
    expect(velaSymbolTicker("BTCUSDT")).toBe("BTCUSDT");
  });
});
