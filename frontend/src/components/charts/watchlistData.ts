import { SYMBOL_CATALOG } from "./symbols";

/**
 * The watchlist's model: what a row is, what the panel shows, and what
 * survives a reload.
 *
 * Rows are ordered by the list itself (custom order), grouped into sections by
 * asset class while displayed. Adding is deduped on the bare ticker, and every
 * mutation returns a new list so the panel can persist exactly what it shows.
 */
export type WatchType = "crypto" | "stock" | "etf" | "index" | "forex";

export interface WatchItem {
  ticker: string;
  type: WatchType;
  description: string;
  prefix?: string;
}

/** Section order and labels, TradingView-style (Crypto first: it is live here). */
export const WATCH_SECTIONS: { type: WatchType; label: string }[] = [
  { type: "crypto", label: "Crypto" },
  { type: "stock", label: "US stocks" },
  { type: "etf", label: "ETFs" },
  { type: "index", label: "Indices" },
  { type: "forex", label: "Forex & metals" },
];

export const WATCHLIST_STORAGE_KEY = "omega.vela.watchlist.v1";

/** A first-run list: bitcoin and the majors, then the names people actually watch. */
export const DEFAULT_WATCHLIST: WatchItem[] = [
  { ticker: "BTCUSDT", type: "crypto", description: "Bitcoin / TetherUS", prefix: "BINANCE" },
  { ticker: "ETHUSDT", type: "crypto", description: "Ethereum / TetherUS", prefix: "BINANCE" },
  { ticker: "SOLUSDT", type: "crypto", description: "Solana / TetherUS", prefix: "BINANCE" },
  { ticker: "BNBUSDT", type: "crypto", description: "BNB / TetherUS", prefix: "BINANCE" },
  { ticker: "XRPUSDT", type: "crypto", description: "XRP / TetherUS", prefix: "BINANCE" },
  { ticker: "DOGEUSDT", type: "crypto", description: "Dogecoin / TetherUS", prefix: "BINANCE" },
  { ticker: "NVDA", type: "stock", description: "NVIDIA Corporation", prefix: "NASDAQ" },
  { ticker: "AAPL", type: "stock", description: "Apple Inc.", prefix: "NASDAQ" },
  { ticker: "TSLA", type: "stock", description: "Tesla, Inc.", prefix: "NASDAQ" },
  { ticker: "MSFT", type: "stock", description: "Microsoft Corporation", prefix: "NASDAQ" },
  { ticker: "SPY", type: "etf", description: "SPDR S&P 500 ETF Trust", prefix: "AMEX" },
  { ticker: "QQQ", type: "etf", description: "Invesco QQQ Trust", prefix: "NASDAQ" },
  { ticker: "N225", type: "index", description: "Nikkei 225 Index", prefix: "JPX" },
  { ticker: "XAUUSD", type: "forex", description: "Gold / US Dollar", prefix: "FX" },
];

const CRYPTO_SUFFIX = /(USDT|USDC|BUSD|FDUSD|TUSD|USD)$/;

/** A named list. The panel switches between them; each keeps its own order. */
export interface WatchList {
  id: string;
  name: string;
  items: WatchItem[];
}

/** The persisted document: every list plus which one is on screen. */
export interface WatchlistStore {
  version: 2;
  activeId: string;
  lists: WatchList[];
}

export const WATCHLIST_LISTS_KEY = "omega.vela.watchlists.v2";
const DEFAULT_LIST_ID = "main";

function listId(): string {
  return `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function defaultStore(): WatchlistStore {
  return { version: 2, activeId: DEFAULT_LIST_ID, lists: [{ id: DEFAULT_LIST_ID, name: "My watchlist", items: [...DEFAULT_WATCHLIST] }] };
}

function sanitizeList(value: unknown, index: number): WatchList | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const items = Array.isArray(row.items)
    ? row.items.map(sanitizeItem).filter((item): item is WatchItem => item !== null)
    : [];
  const name = typeof row.name === "string" && row.name.trim() ? row.name.trim().slice(0, 40) : `List ${index + 1}`;
  const id = typeof row.id === "string" && row.id ? row.id : listId();
  return { id, name, items };
}

/** Lists, active selection, and a one-time migration of the single-list document. */
export function loadWatchlistStore(): WatchlistStore {
  try {
    const raw = localStorage.getItem(WATCHLIST_LISTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown> | null;
      const lists = Array.isArray(parsed?.lists)
        ? parsed.lists.map(sanitizeList).filter((list): list is WatchList => list !== null)
        : [];
      if (lists.length) {
        const activeId = typeof parsed?.activeId === "string" && lists.some((list) => list.id === parsed.activeId)
          ? parsed.activeId
          : lists[0]!.id;
        return { version: 2, activeId, lists };
      }
    }
  } catch {
    // Fall through to the migration / defaults.
  }
  const legacy = readLegacyList();
  return { version: 2, activeId: DEFAULT_LIST_ID, lists: [{ id: DEFAULT_LIST_ID, name: "My watchlist", items: legacy }] };
}

function readLegacyList(): WatchItem[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [...DEFAULT_WATCHLIST];
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown })?.items;
    if (!Array.isArray(list)) return [...DEFAULT_WATCHLIST];
    const items = list.map(sanitizeItem).filter((row): row is WatchItem => row !== null);
    return items.length ? items : [...DEFAULT_WATCHLIST];
  } catch {
    return [...DEFAULT_WATCHLIST];
  }
}

export function saveWatchlistStore(store: WatchlistStore): void {
  try {
    localStorage.setItem(WATCHLIST_LISTS_KEY, JSON.stringify(store));
  } catch {
    // Private mode: the lists still work for this session.
  }
}

export function activeListOf(store: WatchlistStore): WatchList {
  return store.lists.find((list) => list.id === store.activeId) ?? store.lists[0] ?? defaultStore().lists[0]!;
}

export function setActiveList(store: WatchlistStore, id: string): WatchlistStore {
  if (!store.lists.some((list) => list.id === id)) return store;
  return { ...store, activeId: id };
}

export function createList(store: WatchlistStore, name?: string): WatchlistStore {
  const next: WatchList = {
    id: listId(),
    name: (name ?? `List ${store.lists.length + 1}`).trim().slice(0, 40) || `List ${store.lists.length + 1}`,
    items: [],
  };
  return { ...store, activeId: next.id, lists: [...store.lists, next] };
}

export function renameList(store: WatchlistStore, id: string, name: string): WatchlistStore {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return store;
  return { ...store, lists: store.lists.map((list) => (list.id === id ? { ...list, name: trimmed } : list)) };
}

/** Removes a list; the last one can never be removed (the panel needs a home). */
export function deleteList(store: WatchlistStore, id: string): WatchlistStore {
  if (store.lists.length <= 1) return store;
  const lists = store.lists.filter((list) => list.id !== id);
  const activeId = store.activeId === id ? lists[0]!.id : store.activeId;
  return { ...store, activeId, lists };
}

/** Replace the active list's items, keeping the rest of the document intact. */
export function withActiveItems(store: WatchlistStore, items: WatchItem[]): WatchlistStore {
  const active = activeListOf(store);
  return { ...store, lists: store.lists.map((list) => (list.id === active.id ? { ...list, items } : list)) };
}

/**
 * Move `ticker` in front of (or behind) `target` — the drop half decides. A drag
 * across asset classes is refused (the section would re-bucket it on paint), so
 * the caller can simply ignore the result when `from` and `to` disagree.
 */
export function reorderItems(
  items: WatchItem[],
  ticker: string,
  target: string,
  position: "before" | "after",
): WatchItem[] {
  const from = items.findIndex((item) => item.ticker === ticker);
  const to = items.findIndex((item) => item.ticker === target);
  if (from < 0 || to < 0 || from === to || items[from]!.type !== items[to]!.type) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  const insertAt = position === "after"
    ? (from < to ? to : to + 1)
    : (from < to ? to - 1 : to);
  next.splice(insertAt, 0, moved!);
  return next;
}

/** Crypto rows stream from Binance; everything else is polled through the gateway. */
export function isCryptoTicker(ticker: string, type?: WatchType): boolean {
  if (type) return type === "crypto";
  const bare = ticker.trim().toUpperCase();
  if (!CRYPTO_SUFFIX.test(bare)) return false;
  // "XAUUSD" style metals end in USD too; the catalog knows their class.
  const known = SYMBOL_CATALOG.find((row) => row.ticker.toUpperCase() === bare);
  return known ? known.type === "crypto" : true;
}

function normalizeType(value: unknown): WatchType {
  return value === "crypto" || value === "etf" || value === "index" || value === "forex" ? value : "stock";
}

export function sanitizeItem(value: unknown): WatchItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const ticker = typeof row.ticker === "string" ? row.ticker.trim().toUpperCase() : "";
  if (!ticker || !/^[A-Z0-9.^=:_-]{1,24}$/.test(ticker)) return null;
  return {
    ticker,
    type: normalizeType(row.type),
    description: typeof row.description === "string" ? row.description.slice(0, 80) : ticker,
    ...(typeof row.prefix === "string" ? { prefix: row.prefix } : {}),
  };
}

/** The active list's items (the single-list view kept for older callers). */
export function loadWatchlist(): WatchItem[] {
  return activeListOf(loadWatchlistStore()).items;
}

/** Replace the active list's items and persist the document. */
export function saveWatchlist(items: WatchItem[]): void {
  saveWatchlistStore(withActiveItems(loadWatchlistStore(), items));
}

export function addItem(items: WatchItem[], item: WatchItem): WatchItem[] {
  const ticker = item.ticker.toUpperCase();
  if (items.some((row) => row.ticker === ticker)) return items;
  return [...items, { ...item, ticker }];
}

export function removeItem(items: WatchItem[], ticker: string): WatchItem[] {
  return items.filter((row) => row.ticker !== ticker.toUpperCase());
}

/** Catalog matches for the add field, best first, never a symbol already listed. */
export function suggestSymbols(query: string, items: WatchItem[], limit = 6): WatchItem[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const have = new Set(items.map((row) => row.ticker));
  const matches: { item: WatchItem; score: number }[] = [];
  for (const row of SYMBOL_CATALOG) {
    const ticker = row.ticker.toUpperCase();
    if (have.has(ticker)) continue;
    const description = (row.description ?? "").toUpperCase();
    const score = ticker === q ? 0 : ticker.startsWith(q) ? 1 : description.includes(q) ? 2 : 0;
    if (score === 0) continue;
    matches.push({
      item: {
        ticker: row.ticker,
        type: normalizeType(row.type),
        description: row.description ?? row.ticker,
        ...(row.prefix ? { prefix: row.prefix } : {}),
      },
      score,
    });
  }
  return matches.sort((a, b) => a.score - b.score || a.item.ticker.localeCompare(b.item.ticker))
    .slice(0, limit)
    .map((row) => row.item);
}

/** A raw ticker typed into the add field: catalog row when known, else classified. */
export function itemFromQuery(query: string): WatchItem | null {
  const ticker = query.trim().toUpperCase();
  if (!ticker || !/^[A-Z0-9.^=:_-]{1,24}$/.test(ticker)) return null;
  const known = SYMBOL_CATALOG.find((row) => row.ticker.toUpperCase() === ticker);
  if (known) {
    return {
      ticker: known.ticker,
      type: normalizeType(known.type),
      description: known.description ?? known.ticker,
      ...(known.prefix ? { prefix: known.prefix } : {}),
    };
  }
  return {
    ticker,
    type: isCryptoTicker(ticker) ? "crypto" : "stock",
    description: ticker,
  };
}

export interface WatchSection {
  type: WatchType;
  label: string;
  items: WatchItem[];
}

/** Rows grouped for display; empty sections are dropped, section order is fixed. */
export function groupItems(items: WatchItem[]): WatchSection[] {
  const sections: WatchSection[] = [];
  for (const section of WATCH_SECTIONS) {
    const rows = items.filter((item) => item.type === section.type);
    if (rows.length) sections.push({ ...section, items: rows });
  }
  return sections;
}

export type WatchSort = "custom" | "change" | "ticker" | "name";

/** Sort inside each section. "custom" keeps the saved order. */
export function sortItems(
  items: WatchItem[],
  by: WatchSort,
  dir: 1 | -1,
  changeOf?: (ticker: string) => number | null,
): WatchItem[] {
  if (by === "custom") return [...items];
  const key = (item: WatchItem) => {
    if (by === "ticker") return item.ticker;
    if (by === "name") return item.description;
    const change = changeOf?.(item.ticker);
    return change ?? Number.NEGATIVE_INFINITY;
  };
  return [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (typeof ka === "string" && typeof kb === "string") return ka.localeCompare(kb) * dir;
    return ((ka as number) - (kb as number)) * dir;
  });
}
