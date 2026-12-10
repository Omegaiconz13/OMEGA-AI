import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_WATCHLIST,
  WATCHLIST_LISTS_KEY,
  WATCHLIST_STORAGE_KEY,
  addItem,
  createList,
  deleteList,
  loadWatchlistStore,
  reorderItems,
  renameList,
  setActiveList,
  groupItems,
  isCryptoTicker,
  itemFromQuery,
  loadWatchlist,
  removeItem,
  saveWatchlist,
  sanitizeItem,
  sortItems,
  suggestSymbols,
  type WatchItem,
} from "../watchlistData";

beforeEach(() => {
  localStorage.clear();
});

describe("watchlist model", () => {
  it("seeds a first-run list that mixes crypto and equities", () => {
    const list = loadWatchlist();
    expect(list).toEqual(DEFAULT_WATCHLIST);
    expect(list.some((item) => item.type === "crypto")).toBe(true);
    expect(list.some((item) => item.type === "stock")).toBe(true);
  });

  it("adds once and removes by bare ticker", () => {
    let list: WatchItem[] = [];
    list = addItem(list, { ticker: "tsla", type: "stock", description: "Tesla" });
    list = addItem(list, { ticker: "TSLA", type: "stock", description: "Tesla" });
    expect(list.map((item) => item.ticker)).toEqual(["TSLA"]);
    list = removeItem(list, "tsla");
    expect(list).toEqual([]);
  });

  it("persists and restores the exact list and order", () => {
    const list: WatchItem[] = [
      { ticker: "SOLUSDT", type: "crypto", description: "Solana" },
      { ticker: "AAPL", type: "stock", description: "Apple" },
    ];
    saveWatchlist(list);
    expect(loadWatchlist()).toEqual(list);
    expect(localStorage.getItem(WATCHLIST_LISTS_KEY)).toBeTruthy();
  });

  it("migrates the single-list document into the multi-list store once", () => {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify({
      version: 1,
      items: [{ ticker: "msft", type: "stock", description: "Microsoft" }],
    }));
    const store = loadWatchlistStore();
    expect(store.lists).toHaveLength(1);
    expect(store.lists[0]!.name).toBe("My watchlist");
    expect(store.lists[0]!.items).toEqual([{ ticker: "MSFT", type: "stock", description: "Microsoft" }]);
    expect(store.activeId).toBe(store.lists[0]!.id);
  });

  it("creates, switches, renames and deletes lists, never removing the last", () => {
    let store = loadWatchlistStore();
    const first = store.lists[0]!.id;
    store = createList(store, "Majors");
    expect(store.lists).toHaveLength(2);
    expect(store.lists[1]!.name).toBe("Majors");
    expect(store.activeId).toBe(store.lists[1]!.id);

    const created = store.activeId;
    store = setActiveList(store, first);
    expect(store.activeId).toBe(first);

    store = renameList(store, created, "Crypto majors");
    expect(store.lists.find((list) => list.id === created)!.name).toBe("Crypto majors");

    store = deleteList(store, created);
    expect(store.lists).toHaveLength(1);
    expect(deleteList(store, store.lists[0]!.id).lists).toHaveLength(1);
  });

  it("reorders rows within a section and refuses across sections", () => {
    const crypto: WatchItem[] = [
      { ticker: "BTCUSDT", type: "crypto", description: "Bitcoin" },
      { ticker: "ETHUSDT", type: "crypto", description: "Ethereum" },
      { ticker: "SOLUSDT", type: "crypto", description: "Solana" },
    ];
    expect(reorderItems(crypto, "SOLUSDT", "BTCUSDT", "before").map((i) => i.ticker))
      .toEqual(["SOLUSDT", "BTCUSDT", "ETHUSDT"]);
    expect(reorderItems(crypto, "BTCUSDT", "SOLUSDT", "after").map((i) => i.ticker))
      .toEqual(["ETHUSDT", "SOLUSDT", "BTCUSDT"]);
    const mixed = [...crypto, { ticker: "AAPL", type: "stock", description: "Apple" }] as WatchItem[];
    expect(reorderItems(mixed, "BTCUSDT", "AAPL", "before")).toBe(mixed);
  });

  it("falls back to the defaults on unreadable storage", () => {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, "{broken");
    expect(loadWatchlist()).toEqual(DEFAULT_WATCHLIST);
  });

  it("sanitizes untrusted rows", () => {
    expect(sanitizeItem({ ticker: "btcusdt", type: "crypto", description: "Bitcoin" })).toMatchObject({
      ticker: "BTCUSDT",
      type: "crypto",
    });
    expect(sanitizeItem({ ticker: "", type: "crypto" })).toBeNull();
    expect(sanitizeItem({ ticker: "A B" })).toBeNull();
    expect(sanitizeItem({ ticker: "XYZ", type: "mystery" })?.type).toBe("stock");
  });

  it("classifies crypto tickers but keeps metals on the gateway", () => {
    expect(isCryptoTicker("BTCUSDT")).toBe(true);
    expect(isCryptoTicker("ETHUSDC")).toBe(true);
    expect(isCryptoTicker("XAUUSD")).toBe(false);
    expect(isCryptoTicker("AAPL")).toBe(false);
    expect(isCryptoTicker("XAUUSD", "crypto")).toBe(true);
  });

  it("groups rows in section order and drops empty sections", () => {
    const sections = groupItems([
      { ticker: "AAPL", type: "stock", description: "Apple" },
      { ticker: "BTCUSDT", type: "crypto", description: "Bitcoin" },
      { ticker: "SPY", type: "etf", description: "S&P 500 ETF" },
    ]);
    expect(sections.map((section) => section.label)).toEqual(["Crypto", "US stocks", "ETFs"]);
    expect(sections[0].items[0].ticker).toBe("BTCUSDT");
  });

  it("sorts by symbol, name and live change", () => {
    const list: WatchItem[] = [
      { ticker: "MSFT", type: "stock", description: "Microsoft" },
      { ticker: "AAPL", type: "stock", description: "Apple" },
      { ticker: "NVDA", type: "stock", description: "NVIDIA" },
    ];
    expect(sortItems(list, "custom", 1).map((i) => i.ticker)).toEqual(["MSFT", "AAPL", "NVDA"]);
    expect(sortItems(list, "ticker", 1).map((i) => i.ticker)).toEqual(["AAPL", "MSFT", "NVDA"]);
    expect(sortItems(list, "name", -1).map((i) => i.ticker)).toEqual(["NVDA", "MSFT", "AAPL"]);
    const change = (ticker: string) => ({ AAPL: 1.2, MSFT: -0.5, NVDA: 3.4 } as Record<string, number>)[ticker] ?? null;
    expect(sortItems(list, "change", -1, change).map((i) => i.ticker)).toEqual(["NVDA", "AAPL", "MSFT"]);
    expect(sortItems(list, "change", 1, change).map((i) => i.ticker)).toEqual(["MSFT", "AAPL", "NVDA"]);
  });

  it("suggests catalog matches, never one already listed", () => {
    const list: WatchItem[] = [{ ticker: "AAPL", type: "stock", description: "Apple Inc." }];
    const hits = suggestSymbols("app", list);
    expect(hits.every((item) => item.ticker !== "AAPL")).toBe(true);
    const tesla = suggestSymbols("tesla", list);
    expect(tesla[0]).toMatchObject({ ticker: "TSLA", type: "stock" });
    expect(suggestSymbols("", list)).toEqual([]);
    expect(suggestSymbols("qqqqqq", list)).toEqual([]);
  });

  it("builds an item from a raw query, guessing crypto by suffix", () => {
    expect(itemFromQuery("aapl")).toMatchObject({ ticker: "AAPL", type: "stock" });
    expect(itemFromQuery("btcusdt")).toMatchObject({ ticker: "BTCUSDT", type: "crypto" });
    expect(itemFromQuery("FOOUSDT")).toMatchObject({ ticker: "FOOUSDT", type: "crypto", description: "FOOUSDT" });
    expect(itemFromQuery("")).toBeNull();
  });
});
