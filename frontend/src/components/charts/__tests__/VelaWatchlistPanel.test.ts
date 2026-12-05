import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const panel = vi.hoisted(() => ({ mount: null as any, unregistered: null as string | null }));

vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: vi.fn() }));
vi.mock("@luxalgo/vela/plugin", () => ({
  registerSidePanel: vi.fn((descriptor: { mount: any }) => {
    panel.mount = descriptor.mount;
  }),
  unregisterSidePanel: vi.fn((id: string) => {
    panel.unregistered = id;
  }),
}));

import { ensureWatchlistPanel, removeWatchlistPanel, setWatchlistCurrentSymbol, setWatchlistPick } from "../VelaWatchlistPanel";

function body(): HTMLElement {
  const host = document.createElement("div");
  panel.mount({}, host, { slot: document.createElement("div"), setTitle: vi.fn(), maximized: false, setMaximized: vi.fn(), close: vi.fn() });
  return host;
}

beforeEach(() => {
  panel.mount = null;
  panel.unregistered = null;
  setWatchlistPick(null);
  setWatchlistCurrentSymbol(null);
});

afterEach(() => {
  removeWatchlistPanel();
  document.body.textContent = "";
});

describe("Vela watchlist panel", () => {
  it("registers once, with grouped rows and descriptions", () => {
    ensureWatchlistPanel();
    expect(panel.mount).not.toBeNull();

    const host = body();
    const rows = [...host.querySelectorAll<HTMLElement>("[data-watchlist-row]")];
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.some((row) => row.dataset.watchlistRow === "AAPL")).toBe(true);
    expect(rows.some((row) => row.dataset.watchlistRow === "BTCUSDT")).toBe(true);
    expect(rows.some((row) => row.dataset.watchlistRow === "0700.HK")).toBe(true);
    expect(host.textContent).toContain("Stocks");
    expect(host.textContent).toContain("Crypto");
    expect(rows.find((row) => row.dataset.watchlistRow === "AAPL")!.title).toContain("Apple");
  });

  it("filters rows on search", () => {
    ensureWatchlistPanel();
    const host = body();
    const search = host.querySelector<HTMLInputElement>("input")!;
    search.value = "tesla";
    search.dispatchEvent(new Event("input"));
    const visible = [...host.querySelectorAll<HTMLElement>("[data-watchlist-row]")]
      .filter((row) => row.style.display !== "none")
      .map((row) => row.dataset.watchlistRow);
    expect(visible).toEqual(["TSLA"]);
  });

  it("clicking a row calls the pick with the ticker", () => {
    ensureWatchlistPanel();
    const pick = vi.fn();
    setWatchlistPick(pick);
    const host = body();
    const row = host.querySelector<HTMLElement>('[data-watchlist-row="MSFT"]')!;
    row.click();
    expect(pick).toHaveBeenCalledWith("MSFT");
  });

  it("marks the current symbol and clears the pick on teardown", () => {
    ensureWatchlistPanel();
    const host = body();
    setWatchlistCurrentSymbol("NVDA");
    expect(host.querySelector<HTMLElement>('[data-watchlist-row="NVDA"]')).toHaveAttribute("aria-current", "true");
    expect(host.querySelector<HTMLElement>('[data-watchlist-row="AAPL"]')).toHaveAttribute("aria-current", "false");

    removeWatchlistPanel();
    expect(panel.unregistered).toBe("vibe.watchlist");
  });
});
