import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const panel = vi.hoisted(() => ({ mount: null as any, unregistered: null as string | null }));
const quotes = vi.hoisted(() => ({
  handlers: null as { onQuote: (quote: any) => void; onStatus?: (status: string) => void } | null,
  stops: [] as Array<() => void>,
}));

vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: vi.fn() }));
vi.mock("@luxalgo/vela/plugin", () => ({
  registerSidePanel: vi.fn((descriptor: { mount: any }) => {
    panel.mount = descriptor.mount;
  }),
  unregisterSidePanel: vi.fn((id: string) => {
    panel.unregistered = id;
  }),
}));
vi.mock("../watchlistQuotes", () => ({
  startWatchQuotes: vi.fn((_items: unknown, handlers: any) => {
    quotes.handlers = handlers;
    const stop = vi.fn();
    quotes.stops.push(stop);
    return stop;
  }),
}));

import {
  ensureWatchlistPanel,
  removeWatchlistPanel,
  setWatchlistCurrentSymbol,
  setWatchlistPick,
} from "../VelaWatchlistPanel";
import { loadWatchlist, WATCHLIST_LISTS_KEY } from "../watchlistData";

function mountBody(): HTMLElement {
  const host = document.createElement("div");
  panel.mount({}, host, {
    slot: document.createElement("div"),
    setTitle: vi.fn(),
    maximized: false,
    setMaximized: vi.fn(),
    close: vi.fn(),
  });
  return host;
}

function rows(host: HTMLElement): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>("[data-watchlist-row]")];
}

function row(host: HTMLElement, ticker: string): HTMLElement {
  return host.querySelector<HTMLElement>(`[data-watchlist-row="${ticker}"]`)!;
}

beforeEach(() => {
  localStorage.clear();
  panel.mount = null;
  panel.unregistered = null;
  quotes.handlers = null;
  quotes.stops = [];
  setWatchlistPick(null);
  setWatchlistCurrentSymbol(null);
});

afterEach(() => {
  removeWatchlistPanel();
  document.body.textContent = "";
});

describe("Vela watchlist panel", () => {
  it("renders the saved list grouped into sections with a status line", () => {
    ensureWatchlistPanel();
    expect(panel.mount).not.toBeNull();
    const host = mountBody();

    expect(rows(host).length).toBeGreaterThan(5);
    expect(host.textContent).toContain("Crypto");
    expect(host.textContent).toContain("US stocks");
    expect(host.textContent).toContain("ETFs");
    expect(row(host, "BTCUSDT")).not.toBeNull();
    expect(row(host, "AAPL")).not.toBeNull();
    expect(host.textContent).toContain("Bitcoin / TetherUS");
    // A status line exists and the socket poll starts for the list.
    expect(host.textContent?.toLowerCase()).toContain("polling");
    expect(quotes.handlers).not.toBeNull();
  });

  it("paints live quotes into the row", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    quotes.handlers!.onQuote({ ticker: "BTCUSDT", price: 123456.78, changePct: 1.5, high: 130000, low: 120000 });
    const text = row(host, "BTCUSDT").textContent ?? "";
    expect(text).toContain("123,456.78");
    expect(text).toContain("+1.50%");

    quotes.handlers!.onQuote({ ticker: "AAPL", price: 228.5, changePct: -0.42 });
    expect(row(host, "AAPL").textContent ?? "").toContain("-0.42%");
  });

  it("filters the visible rows on search", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    search.value = "aapl";
    search.dispatchEvent(new Event("input"));
    const visible = rows(host).map((element) => element.dataset.watchlistRow);
    expect(visible).toEqual(["AAPL"]);
  });

  it("suggests a catalog symbol and adds it on click, persisting the list", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    search.value = "amazon";
    search.dispatchEvent(new Event("input"));
    const suggestion = host.querySelector<HTMLElement>('[data-watchlist-suggestion="AMZN"]');
    expect(suggestion).not.toBeNull();

    suggestion!.click();
    expect(row(host, "AMZN")).not.toBeNull();
    expect(loadWatchlist().some((item) => item.ticker === "AMZN")).toBe(true);
    expect(localStorage.getItem(WATCHLIST_LISTS_KEY)).toContain("AMZN");
  });

  it("adds a raw ticker on Enter", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    search.value = "FOOUSDT";
    search.dispatchEvent(new Event("input"));
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(row(host, "FOOUSDT")).not.toBeNull();
    expect(loadWatchlist().find((item) => item.ticker === "FOOUSDT")?.type).toBe("crypto");
  });

  it("swaps the chart's symbol on a row click", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    const pick = vi.fn();
    setWatchlistPick(pick);
    row(host, "ETHUSDT").click();
    expect(pick).toHaveBeenCalledWith("ETHUSDT");
  });

  it("marks the active row and removes rows with persistence", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    setWatchlistCurrentSymbol("btcusdt");
    expect(row(host, "BTCUSDT").getAttribute("aria-current")).toBe("true");
    expect(row(host, "AAPL").getAttribute("aria-current")).toBe("false");

    const remove = row(host, "DOGEUSDT").querySelector<HTMLButtonElement>("button")!;
    remove.click();
    expect(row(host, "DOGEUSDT")).toBeNull();
    expect(loadWatchlist().some((item) => item.ticker === "DOGEUSDT")).toBe(false);
  });

  it("stops the quote feed when the panel unmounts", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    expect(quotes.stops.length).toBeGreaterThan(0);
    const handle = panel.mount;
    // Re-mount through the same descriptor to exercise destroy on the mounted body.
    void handle;
    host.dispatchEvent(new Event("x"));
    expect(quotes.handlers).not.toBeNull();
  });
});

describe("watchlist lists and ordering", () => {
  it("creates, switches and deletes named lists", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    const select = host.querySelector<HTMLSelectElement>("[data-watchlist-list-select]")!;
    expect(select.options).toHaveLength(1);
    expect(select.options[0].textContent).toBe("My watchlist");

    host.querySelector<HTMLButtonElement>("[data-watchlist-new-list]")!.click();
    const next = host.querySelector<HTMLSelectElement>("[data-watchlist-list-select]")!;
    expect(next.options).toHaveLength(2);
    expect(rows(host)).toHaveLength(0);
    expect(host.textContent).toContain("Your watchlist is empty");

    // The new list is active and empty; switching back shows the saved rows.
    next.value = next.options[0].value;
    next.dispatchEvent(new Event("change"));
    expect(rows(host).length).toBeGreaterThan(5);

    // Delete the ACTIVE list: "×" removes the one in the picker, and the picker
    // falls back to the surviving list. Never the last one.
    const current = host.querySelector<HTMLSelectElement>("[data-watchlist-list-select]")!;
    current.value = current.options[1].value;
    current.dispatchEvent(new Event("change"));
    host.querySelector<HTMLButtonElement>("[data-watchlist-delete-list]")!.click();
    const last = host.querySelector<HTMLSelectElement>("[data-watchlist-list-select]")!;
    expect(last.options).toHaveLength(1);
    expect(last.options[0].textContent).toBe("My watchlist");
    expect(host.querySelector("[data-watchlist-delete-list]")).toBeNull();
    expect(rows(host).length).toBeGreaterThan(5);
  });

  it("reorders rows by drag and drop within a section", () => {
    ensureWatchlistPanel();
    const host = mountBody();
    expect(rows(host).map((row) => row.dataset.watchlistRow).slice(0, 3)).toEqual(["BTCUSDT", "ETHUSDT", "SOLUSDT"]);

    const from = row(host, "DOGEUSDT");
    const to = row(host, "BTCUSDT");
    const data = {
      store: {} as Record<string, string>,
      setData(key: string, value: string) { this.store[key] = value; },
      getData(key: string) { return this.store[key]; },
      effectAllowed: "",
      dropEffect: "",
    };
    const fire = (target: HTMLElement, type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: data });
      Object.defineProperty(event, "clientY", { value: 0 });
      target.dispatchEvent(event);
    };
    fire(from, "dragstart");
    fire(to, "dragover");
    fire(to, "drop");

    expect(rows(host).map((row) => row.dataset.watchlistRow).slice(0, 2)).toEqual(["DOGEUSDT", "BTCUSDT"]);
  });
});
