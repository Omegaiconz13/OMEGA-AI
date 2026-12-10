import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerSidePanel, unregisterSidePanel, type SidePanelHandle } from "@luxalgo/vela/plugin";
import {
  activeListOf,
  addItem,
  createList,
  deleteList,
  groupItems,
  itemFromQuery,
  loadWatchlistStore,
  removeItem,
  reorderItems,
  saveWatchlistStore,
  setActiveList,
  sortItems,
  suggestSymbols,
  withActiveItems,
  type WatchItem,
  type WatchSort,
  type WatchType,
  type WatchlistStore,
} from "./watchlistData";
import { startWatchQuotes, type WatchQuote, type WatchStatus } from "./watchlistQuotes";

/**
 * A real watchlist: live prices, session change, day range, sections, sorting,
 * search-to-add and remove — modelled on the chart shells traders know (and on
 * Vela's own chrome language: compact rows, muted secondary text, hover wash,
 * 10px uppercase section heads).
 *
 * Crypto rows stream from Binance (one combined socket for the whole list);
 * stocks, ETFs, indices and FX are polled through the app's gateway. The list
 * itself is persisted, so a reader's edits and order survive a reload.
 */
const PANEL_ID = "vibe.watchlist";
const ICON_ID = "vibe-watchlist";

const WATCHLIST_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"',
  'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">',
  '<path d="M5.75 4.25h7.5M5.75 8h7.5M5.75 11.75h7.5"/>',
  '<circle cx="2.75" cy="4.25" r="0.75" fill="currentColor" stroke="none"/>',
  '<circle cx="2.75" cy="8" r="0.75" fill="currentColor" stroke="none"/>',
  '<circle cx="2.75" cy="11.75" r="0.75" fill="currentColor" stroke="none"/>',
  "</svg>",
].join("");

export type WatchlistPick = (ticker: string) => void;

let pickRef: WatchlistPick | null = null;
let currentSymbolRef = "";

export function setWatchlistPick(pick: WatchlistPick | null): void {
  pickRef = pick;
}

/** Bodies currently mounted in the shell — the highlight updates all of them. */
const mountedBodies = new Set<HTMLElement>();

/** Symbol shown in the active cell; highlights its row in every mounted panel. */
export function setWatchlistCurrentSymbol(symbol: string | null): void {
  const next = (symbol ?? "").toUpperCase();
  if (next === currentSymbolRef) return;
  currentSymbolRef = next;
  for (const body of mountedBodies) {
    body.querySelectorAll<HTMLElement>("[data-watchlist-row]").forEach((row) => {
      row.setAttribute("aria-current", row.dataset.watchlistRow === next ? "true" : "false");
    });
  }
}

interface QuoteState {
  quotes: Map<string, WatchQuote>;
  status: WatchStatus;
}

interface PanelState {
  /** The whole multi-list document; `items` mirrors the active list. */
  store: WatchlistStore;
  items: WatchItem[];
  collapsed: Set<WatchType>;
  query: string;
  sortBy: WatchSort;
  sortDir: 1 | -1;
  quote: QuoteState;
  stopQuotes: (() => void) | null;
}

/** Replace the active list's items, persist, and refresh the cached view. */
function commit(state: PanelState, items: WatchItem[]): void {
  state.store = withActiveItems(state.store, items);
  state.items = items;
  saveWatchlistStore(state.store);
}

interface RowRefs {
  row: HTMLElement;
  price: HTMLElement;
  change: HTMLElement;
  rangeFill: HTMLElement | null;
  rangeDot: HTMLElement | null;
}

const panels = new Map<HTMLElement, { state: PanelState; rows: Map<string, RowRefs>; list: HTMLElement; status: HTMLElement; suggestions: HTMLElement }>();

function element<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

function priceFormat(price: number): string {
  const digits = price >= 1000 ? 2 : price >= 1 ? 3 : price >= 0.01 ? 5 : 8;
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(price);
}

function changeFormat(change: number | null): string {
  if (change === null || !Number.isFinite(change)) return "—";
  return `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`;
}

function changeColor(change: number | null): string {
  if (change === null) return "inherit";
  return change >= 0 ? "var(--vela-up, #26a69a)" : "var(--vela-down, #ef5350)";
}

function statusLabel(status: WatchStatus): { text: string; color: string } {
  switch (status) {
    case "live": return { text: "Live", color: "#22c55e" };
    case "polling": return { text: "Polling", color: "#f59e0b" };
    case "delayed": return { text: "Delayed", color: "#60a5fa" };
    default: return { text: "Offline", color: "#ef4444" };
  }
}

function buildRow(state: PanelState, item: WatchItem): RowRefs {
  const row = element("div", "position:relative;display:flex;flex-direction:column;gap:1px;padding:5px 8px 6px;" +
    "border-radius:6px;cursor:pointer;outline:none");
  row.dataset.watchlistRow = item.ticker;
  row.setAttribute("role", "button");
  row.tabIndex = 0;
  row.setAttribute("aria-current", item.ticker === currentSymbolRef ? "true" : "false");
  row.setAttribute("aria-label", `${item.ticker} — ${item.description}`);

  const main = element("div", "display:flex;align-items:baseline;gap:8px");
  const ticker = element("span", "flex:1;min-width:0;font-weight:600;font-size:11.5px;overflow:hidden;" +
    "text-overflow:ellipsis;white-space:nowrap", item.ticker);
  const price = element("span", "font-family:var(--vela-mono, ui-monospace, monospace);font-size:11px;" +
    "font-variant-numeric:tabular-nums", "—");
  main.append(ticker, price);

  const sub = element("div", "display:flex;align-items:baseline;gap:8px");
  const name = element("span", "flex:1;min-width:0;font-size:10px;opacity:.55;overflow:hidden;" +
    "text-overflow:ellipsis;white-space:nowrap", item.description);
  const change = element("span", "font-size:10px;font-variant-numeric:tabular-nums", "—");
  sub.append(name, change);

  // Day range track: low on the left, high on the right, the last price as a dot.
  const crypto = item.type === "crypto";
  const range = crypto ? element("div", "position:relative;height:2px;margin-top:4px;border-radius:1px;" +
    "background:color-mix(in srgb, currentColor 15%, transparent)") : null;
  const rangeFill = range ? element("div", "position:absolute;inset:0 auto 0 0;width:0;border-radius:1px;" +
    "background:color-mix(in srgb, currentColor 35%, transparent)") : null;
  const rangeDot = range ? element("div", "position:absolute;top:50%;left:0;width:4px;height:4px;" +
    "margin:-2px 0 0 -2px;border-radius:50%;background:currentColor") : null;
  if (range) {
    range.append(rangeFill!, rangeDot!);
  }

  const remove = element("button", "position:absolute;top:3px;right:3px;display:none;width:16px;height:16px;" +
    "padding:0;border:0;border-radius:4px;background:transparent;color:inherit;opacity:.6;cursor:pointer;" +
    "font-size:12px;line-height:1", "×");
  remove.type = "button";
  remove.title = `Remove ${item.ticker}`;
  remove.setAttribute("aria-label", `Remove ${item.ticker} from watchlist`);
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    commit(state, removeItem(state.items, item.ticker));
    state.quote.quotes.delete(item.ticker);
    renderList(state);
    restartQuotes(state);
  });

  // Drag to reorder within a section: the drop half picks before/after.
  row.draggable = true;
  row.dataset.watchlistDrag = "true";
  row.addEventListener("dragstart", (event) => {
    event.stopPropagation();
    event.dataTransfer?.setData("text/plain", item.ticker);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    row.style.opacity = ".45";
  });
  row.addEventListener("dragend", () => { row.style.opacity = "1"; });
  row.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    row.style.boxShadow = "inset 0 1px 0 0 currentColor";
  });
  row.addEventListener("dragleave", () => { row.style.boxShadow = "none"; });
  row.addEventListener("drop", (event) => {
    event.preventDefault();
    row.style.boxShadow = "none";
    const dragged = event.dataTransfer?.getData("text/plain") ?? "";
    if (!dragged || dragged === item.ticker) return;
    const rect = row.getBoundingClientRect();
    const position = event.clientY > rect.top + rect.height / 2 ? "after" : "before";
    const next = reorderItems(state.items, dragged, item.ticker, position);
    if (next === state.items) return;
    commit(state, next);
    renderList(state);
  });

  row.addEventListener("mouseenter", () => {
    row.style.background = "color-mix(in srgb, currentColor 9%, transparent)";
    remove.style.display = "block";
  });
  row.addEventListener("mouseleave", () => {
    row.style.background = row.getAttribute("aria-current") === "true"
      ? "color-mix(in srgb, currentColor 12%, transparent)"
      : "transparent";
    remove.style.display = "none";
  });
  row.addEventListener("click", () => pickRef?.(item.ticker));
  row.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pickRef?.(item.ticker);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove.click();
    }
  });

  row.append(main, sub, ...(range ? [range] : []), remove);
  return { row, price, change, rangeFill, rangeDot };
}

function paintRow(refs: RowRefs, quote: WatchQuote | undefined): void {
  if (!quote) return;
  refs.price.textContent = priceFormat(quote.price);
  refs.change.textContent = changeFormat(quote.changePct);
  refs.change.style.color = changeColor(quote.changePct);
  if (refs.rangeFill && refs.rangeDot && quote.high !== undefined && quote.low !== undefined && quote.high > quote.low) {
    const position = Math.min(1, Math.max(0, (quote.price - quote.low) / (quote.high - quote.low)));
    refs.rangeFill.style.width = `${(position * 100).toFixed(1)}%`;
    refs.rangeDot.style.left = `${(position * 100).toFixed(1)}%`;
  }
}

function visibleRows(state: PanelState): WatchItem[] {
  const query = state.query.trim().toUpperCase();
  const filtered = query
    ? state.items.filter((item) => item.ticker.includes(query) || item.description.toUpperCase().includes(query))
    : state.items;
  return sortItems(filtered, state.sortBy, state.sortDir, (ticker) => state.quote.quotes.get(ticker)?.changePct ?? null);
}

function renderList(state: PanelState): void {
  const panel = [...panels.entries()].find(([, value]) => value.state === state);
  if (!panel) return;
  const [, view] = panel;
  view.rows.clear();
  view.list.textContent = "";
  const rows = visibleRows(state);
  if (!rows.length) {
    view.list.append(element("p", "margin:8px 4px;font-size:11px;opacity:.55",
      state.items.length ? "No symbols match that search." : "Your watchlist is empty. Search a symbol above to add it."));
    return;
  }
  for (const section of groupItems(rows)) {
    const collapsed = state.collapsed.has(section.type);
    const wrap = element("div", "display:flex;flex-direction:column;gap:1px");
    const head = element("button", "display:flex;align-items:center;gap:6px;width:100%;padding:8px 4px 3px;" +
      "border:0;background:transparent;color:inherit;cursor:pointer;text-align:left;" +
      "font-size:9px;letter-spacing:.08em;text-transform:uppercase;opacity:.55");
    head.type = "button";
    head.setAttribute("aria-expanded", collapsed ? "false" : "true");
    head.append(
      element("span", "", collapsed ? "▸" : "▾"),
      element("span", "flex:1", section.label),
      element("span", "", String(section.items.length)),
    );
    head.addEventListener("click", () => {
      if (state.collapsed.has(section.type)) state.collapsed.delete(section.type);
      else state.collapsed.add(section.type);
      renderList(state);
    });
    wrap.append(head);
    if (!collapsed) {
      for (const item of section.items) {
        const refs = buildRow(state, item);
        paintRow(refs, state.quote.quotes.get(item.ticker));
        view.rows.set(item.ticker, refs);
        wrap.append(refs.row);
      }
    }
    view.list.append(wrap);
  }
  if (currentSymbolRef) setWatchlistCurrentSymbol(currentSymbolRef);
}

function renderSuggestions(state: PanelState): void {
  const panel = [...panels.entries()].find(([, value]) => value.state === state);
  if (!panel) return;
  const { suggestions } = panel[1];
  suggestions.textContent = "";
  const query = state.query.trim();
  if (!query) {
    suggestions.style.display = "none";
    return;
  }
  const matches = suggestSymbols(query, state.items);
  const raw = itemFromQuery(query);
  const canAddRaw = raw && !state.items.some((item) => item.ticker === raw.ticker)
    && !matches.some((item) => item.ticker === raw.ticker);
  if (!matches.length && !canAddRaw) {
    suggestions.style.display = "none";
    return;
  }
  suggestions.style.display = "block";
  const add = (item: WatchItem) => {
    commit(state, addItem(state.items, item));
    state.query = "";
    const input = suggestions.parentElement?.querySelector<HTMLInputElement>("input[type=search]");
    if (input) input.value = "";
    suggestions.style.display = "none";
    renderList(state);
    restartQuotes(state);
  };
  for (const item of matches) {
    const row = element("button", "display:flex;width:100%;gap:6px;padding:4px 6px;border:0;border-radius:4px;" +
      "background:transparent;color:inherit;cursor:pointer;text-align:left;font-size:10.5px");
    row.type = "button";
    row.dataset.watchlistSuggestion = item.ticker;
    row.append(
      element("span", "font-weight:600", item.ticker),
      element("span", "flex:1;min-width:0;opacity:.55;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", item.description),
      element("span", "opacity:.45", "+"),
    );
    row.addEventListener("mouseenter", () => { row.style.background = "color-mix(in srgb, currentColor 10%, transparent)"; });
    row.addEventListener("mouseleave", () => { row.style.background = "transparent"; });
    row.addEventListener("click", () => add(item));
    suggestions.append(row);
  }
  if (canAddRaw) {
    const row = element("button", "display:flex;width:100%;gap:6px;padding:4px 6px;border:0;border-radius:4px;" +
      "background:transparent;color:inherit;cursor:pointer;text-align:left;font-size:10.5px");
    row.type = "button";
    row.dataset.watchlistSuggestion = raw!.ticker;
    row.append(
      element("span", "font-weight:600", raw!.ticker),
      element("span", "flex:1;opacity:.55", "Add symbol"),
      element("span", "opacity:.45", "+"),
    );
    row.addEventListener("click", () => add(raw!));
    suggestions.append(row);
  }
}

function setStatus(state: PanelState, status: WatchStatus): void {
  state.quote.status = status;
  const panel = [...panels.entries()].find(([, value]) => value.state === state);
  if (!panel) return;
  const { text, color } = statusLabel(status);
  const target = panel[1].status;
  target.textContent = "";
  target.append(
    element("span", `display:inline-block;width:6px;height:6px;border-radius:50%;background:${color};margin-right:5px`),
    element("span", "", text),
  );
}

function restartQuotes(state: PanelState): void {
  state.stopQuotes?.();
  state.stopQuotes = null;
  state.quote.quotes.clear();
  for (const refs of [...panels.values()].flatMap((view) => [...view.rows.values()])) {
    refs.price.textContent = "—";
    refs.change.textContent = "—";
    refs.change.style.color = "inherit";
  }
  state.stopQuotes = startWatchQuotes(state.items, {
    onQuote: (quote) => {
      state.quote.quotes.set(quote.ticker, quote);
      const rows = [...panels.values()].flatMap((view) => [...view.rows.entries()]);
      for (const [ticker, refs] of rows) {
        if (ticker === quote.ticker) paintRow(refs, quote);
      }
    },
    onStatus: (status) => setStatus(state, status),
  });
  setStatus(state, "polling");
}

function renderBody(body: HTMLElement): void {
  body.textContent = "";
  mountedBodies.add(body);
  body.style.cssText = "display:flex;flex-direction:column;gap:4px;padding:6px 4px 10px;min-height:0";

  const state: PanelState = {
    store: loadWatchlistStore(),
    items: [],
    collapsed: new Set<WatchType>(),
    query: "",
    sortBy: "custom",
    sortDir: 1,
    quote: { quotes: new Map(), status: "polling" },
    stopQuotes: null,
  };
  state.items = activeListOf(state.store).items;

  // Header: status dot + sort controls.
  const header = element("div", "display:flex;align-items:center;gap:6px;padding:0 6px");
  const status = element("div", "flex:1;display:flex;align-items:center;font-size:9.5px;opacity:.6;" +
    "text-transform:uppercase;letter-spacing:.06em", "Polling");
  const sortRow = element("div", "display:flex;gap:2px");
  const sortButtons: Record<WatchSort, HTMLButtonElement> = {} as Record<WatchSort, HTMLButtonElement>;
  (["custom", "ticker", "change"] as WatchSort[]).forEach((kind) => {
    const label = kind === "custom" ? "Custom" : kind === "ticker" ? "A–Z" : "%";
    const button = element("button", "border:0;border-radius:4px;padding:2px 5px;font-size:9.5px;" +
      "background:transparent;color:inherit;opacity:.5;cursor:pointer", label);
    button.type = "button";
    button.dataset.watchlistSort = kind;
    button.setAttribute("aria-pressed", state.sortBy === kind ? "true" : "false");
    button.addEventListener("click", () => {
      if (state.sortBy === kind && kind !== "custom") state.sortDir = state.sortDir === 1 ? -1 : 1;
      else { state.sortBy = kind; state.sortDir = kind === "change" ? -1 : 1; }
      for (const [key, node] of Object.entries(sortButtons)) {
        node.setAttribute("aria-pressed", state.sortBy === key ? "true" : "false");
        node.style.opacity = state.sortBy === key ? "1" : ".5";
        const base = key === "custom" ? "Custom" : key === "ticker" ? "A–Z" : "%";
        node.textContent = state.sortBy === key && key !== "custom" ? `${base} ${state.sortDir === 1 ? "↑" : "↓"}` : base;
      }
      renderList(state);
    });
    sortButtons[kind] = button;
    sortRow.append(button);
  });
  sortButtons.custom.style.opacity = "1";
  header.append(status, sortRow);

  // Lists: switch, create, delete.
  const listRow = element("div", "display:flex;align-items:center;gap:4px;padding:0 6px");
  const listSelect = document.createElement("select");
  listSelect.setAttribute("aria-label", "Watchlist");
  listSelect.dataset.watchlistListSelect = "";
  listSelect.style.cssText = "flex:1;min-width:0;border:1px solid color-mix(in srgb, currentColor 25%, transparent);" +
    "border-radius:5px;background:transparent;color:inherit;font-size:10.5px;padding:3px 4px";
  for (const list of state.store.lists) {
    const option = document.createElement("option");
    option.value = list.id;
    option.textContent = list.name;
    option.style.color = "#111";
    listSelect.append(option);
  }
  listSelect.value = state.store.activeId;
  listSelect.addEventListener("change", () => {
    state.store = setActiveList(state.store, listSelect.value);
    saveWatchlistStore(state.store);
    state.items = activeListOf(state.store).items;
    state.query = "";
    renderBody(body);
  });
  const newList = element("button", "border:1px solid color-mix(in srgb, currentColor 25%, transparent);" +
    "border-radius:5px;padding:2px 6px;background:transparent;color:inherit;font-size:11px;cursor:pointer", "+");
  newList.type = "button";
  newList.title = "New watchlist";
  newList.setAttribute("aria-label", "New watchlist");
  newList.dataset.watchlistNewList = "";
  newList.addEventListener("click", () => {
    state.store = createList(state.store);
    saveWatchlistStore(state.store);
    state.items = activeListOf(state.store).items;
    renderBody(body);
  });
  listRow.append(listSelect);
  if (state.store.lists.length > 1) {
    const delList = element("button", "border:1px solid color-mix(in srgb, currentColor 25%, transparent);" +
      "border-radius:5px;padding:2px 6px;background:transparent;color:inherit;font-size:11px;opacity:.7;cursor:pointer", "×");
    delList.type = "button";
    delList.title = "Delete this watchlist";
    delList.setAttribute("aria-label", "Delete this watchlist");
    delList.dataset.watchlistDeleteList = "";
    delList.addEventListener("click", () => {
      state.store = deleteList(state.store, state.store.activeId);
      saveWatchlistStore(state.store);
      state.items = activeListOf(state.store).items;
      renderBody(body);
    });
    listRow.append(delList);
  }
  listRow.append(newList);

  // Search + add.
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search or add a symbol";
  search.setAttribute("aria-label", "Search or add a watchlist symbol");
  search.style.cssText = "width:calc(100% - 12px);box-sizing:border-box;margin:0 6px;padding:5px 9px;" +
    "border-radius:6px;background:transparent;color:inherit;border:1px solid currentColor;" +
    "border-opacity:.35;opacity:.8;font-size:11px;outline:none";
  const suggestions = element("div", "display:none;margin:0 6px;padding:2px;border-radius:6px;" +
    "border:1px solid color-mix(in srgb, currentColor 22%, transparent)");
  suggestions.dataset.watchlistSuggestions = "";

  const list = element("div", "display:flex;flex-direction:column;padding:0 2px;overflow-y:auto;min-height:0");
  list.dataset.watchlistList = "";

  body.append(header, listRow, search, suggestions, list);
  panels.set(body, { state, rows: new Map(), list, status, suggestions });

  search.addEventListener("input", () => {
    state.query = search.value;
    renderSuggestions(state);
    renderList(state);
  });
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const match = suggestSymbols(state.query, state.items)[0] ?? itemFromQuery(state.query);
    if (!match) return;
    commit(state, addItem(state.items, match));
    search.value = "";
    state.query = "";
    suggestions.style.display = "none";
    renderList(state);
    restartQuotes(state);
  });

  renderList(state);
  restartQuotes(state);
}

let registered = false;

/** Registers the panel once per app load; safe to call on every chart mount. */
export function ensureWatchlistPanel(): void {
  if (registered) return;
  registered = true;
  registerIcon(ICON_ID, WATCHLIST_ICON);
  registerSidePanel({
    id: PANEL_ID,
    title: "Watchlist",
    icon: ICON_ID,
    order: 30,
    width: 268,
    resizable: true,
    minWidth: 220,
    maxWidth: 420,
    placement: "column",
    mount: (_ctx, body): SidePanelHandle => {
      renderBody(body);
      const search = body.querySelector<HTMLInputElement>("input");
      return {
        onOpen: () => search?.focus(),
        destroy: () => {
          const view = panels.get(body);
          view?.state.stopQuotes?.();
          panels.delete(body);
          mountedBodies.delete(body);
          body.textContent = "";
        },
      };
    },
  });
}

export function removeWatchlistPanel(): void {
  if (!registered) return;
  registered = false;
  unregisterSidePanel(PANEL_ID);
}
