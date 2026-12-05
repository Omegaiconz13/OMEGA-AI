import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerSidePanel, unregisterSidePanel, type SidePanelHandle } from "@luxalgo/vela/plugin";
import { SYMBOL_CATALOG } from "./VibeProvider";

/**
 * A watchlist side panel in the shape of the built-in object tree / data
 * window panels: the workspace's `panels` group gains one more toggle, and a
 * row click swaps the active chart's symbol in place.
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

const GROUP_LABELS: Record<string, string> = {
  stock: "Stocks",
  etf: "ETFs",
  crypto: "Crypto",
  index: "Indices",
  forex: "Forex",
  futures: "Futures",
};

export type WatchlistPick = (ticker: string) => void;

let pickRef: WatchlistPick | null = null;
let currentSymbolRef = "";

export function setWatchlistPick(pick: WatchlistPick | null): void {
  pickRef = pick;
}

/** Bodies currently mounted in the shell — the highlight updates all of them. */
const mountedBodies = new Set<HTMLElement>();

export function setWatchlistCurrentSymbol(symbol: string | null): void {
  const next = symbol ?? "";
  if (next === currentSymbolRef) return;
  currentSymbolRef = next;
  for (const body of mountedBodies) {
    body.querySelectorAll<HTMLElement>("[data-watchlist-row]").forEach((row) => {
      row.setAttribute("aria-current", row.dataset.watchlistRow === next ? "true" : "false");
    });
  }
}

/** Renders the searchable, grouped catalog into the panel body. Idempotent. */
function renderBody(body: HTMLElement): void {
  body.textContent = "";
  mountedBodies.add(body);
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search symbols";
  search.setAttribute("aria-label", "Search watchlist");
  search.style.cssText =
    "width:100%;box-sizing:border-box;padding:6px 10px;margin:8px;border-radius:6px;" +
    "background:transparent;color:inherit;border:1px solid currentColor;opacity:.7;font-size:12px";
  const list = document.createElement("div");
  list.style.cssText = "padding:0 8px 12px";

  const groups = new Map<string, HTMLElement>();
  for (const entry of SYMBOL_CATALOG) {
    const groupLabel = GROUP_LABELS[entry.type ?? ""] ?? "Other";
    let group = groups.get(groupLabel);
    if (!group) {
      const heading = document.createElement("div");
      heading.textContent = groupLabel;
      heading.style.cssText = "font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.55;margin:10px 4px 4px";
      list.appendChild(heading);
      group = document.createElement("div");
      list.appendChild(group);
      groups.set(groupLabel, group);
    }
    const row = document.createElement("button");
    row.type = "button";
    row.dataset.watchlistRow = entry.ticker;
    row.setAttribute("aria-current", entry.ticker === currentSymbolRef ? "true" : "false");
    row.textContent = entry.ticker;
    row.title = entry.description ?? entry.ticker;
    row.style.cssText =
      "display:flex;justify-content:space-between;gap:8px;width:100%;padding:6px 8px;" +
      "border:0;background:transparent;color:inherit;text-align:left;font-size:12px;" +
      "border-radius:6px;cursor:pointer";
    const name = document.createElement("span");
    name.textContent = entry.description ?? "";
    name.style.cssText = "opacity:.55;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    row.addEventListener("mouseenter", () => { row.style.background = "color-mix(in srgb, currentColor 12%, transparent)"; });
    row.addEventListener("mouseleave", () => { row.style.background = "transparent"; });
    row.addEventListener("click", () => pickRef?.(entry.ticker));
    const tickerSpan = document.createElement("span");
    tickerSpan.textContent = entry.ticker;
    tickerSpan.style.fontWeight = "600";
    row.append(tickerSpan, name);
    group.appendChild(row);
  }

  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    list.querySelectorAll<HTMLElement>("[data-watchlist-row]").forEach((row) => {
      const match = !query
        || row.dataset.watchlistRow?.toLowerCase().includes(query)
        || row.title.toLowerCase().includes(query);
      row.style.display = match ? "" : "none";
    });
  });

  body.append(search, list);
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
    width: 240,
    resizable: true,
    minWidth: 180,
    maxWidth: 420,
    placement: "column",
    mount: (_ctx, body, _header): SidePanelHandle => {
      renderBody(body);
      const search = body.querySelector("input");
      return {
        onOpen: () => search?.focus(),
        destroy: () => {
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
