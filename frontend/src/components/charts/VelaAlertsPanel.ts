import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerSidePanel, registerWidgetAction, unregisterSidePanel, unregisterWidgetAction, type SidePanelHandle } from "@luxalgo/vela/plugin";
import type { VelaWorkspace } from "@luxalgo/vela/workspace";
import {
  alertMessage,
  createAlert,
  evaluateQuotes,
  loadAlerts,
  notifyAlert,
  rearmAlert,
  removeAlert,
  requestNotificationPermission,
  saveAlerts,
  type AlertDirection,
  type PriceAlert,
} from "./chartAlerts";
import { startWatchQuotes, type WatchStatus } from "./watchlistQuotes";

/**
 * Price alerts: arm a level on the active symbol, watch it on the live feed,
 * and get told — a shell toast, a browser notification when allowed, and a row
 * that turns "triggered" with the price it fired at.
 *
 * State is module-level rather than per-panel: an alert armed from the chart's
 * right-click menu keeps watching with the panel closed, and every mounted copy
 * of the panel renders the same list.
 */
const PANEL_ID = "vibe.alerts";
const PANEL_SIZE = 268;
const ICON_ID = "vibe-alerts";

const ALERTS_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"',
  ' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M8 2.25a3.75 3.75 0 0 1 3.75 3.75c0 3 1.25 4 1.25 4H3s1.25-1 1.25-4A3.75 3.75 0 0 1 8 2.25Z"/>',
  '<path d="M6.5 12.5a1.5 1.5 0 0 0 3 0"/>',
  "</svg>",
].join("");

let alerts: PriceAlert[] = loadAlerts();
const lastSeen = new Map<string, number>();
const lastQuote = new Map<string, number>();
const bodies = new Set<HTMLElement>();
let workspaceRef: VelaWorkspace | null = null;
let currentSymbol = "";
let status: WatchStatus = "offline";
let stopQuotes: (() => void) | null = null;
let formDirection: AlertDirection = "above";
let formError = "";

function element<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatPrice(value: number): string {
  const digits = value >= 1000 ? 2 : value >= 1 ? 3 : value >= 0.01 ? 5 : 8;
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function statusLabel(value: WatchStatus): { text: string; color: string } {
  switch (value) {
    case "live": return { text: "Live", color: "#22c55e" };
    case "polling": return { text: "Polling", color: "#f59e0b" };
    case "delayed": return { text: "Delayed", color: "#60a5fa" };
    default: return { text: "Idle", color: "#94a3b8" };
  }
}

function armedSymbols(): string[] {
  return [...new Set(alerts.filter((alert) => alert.status === "armed").map((alert) => alert.symbol))];
}

function restartWatcher(): void {
  stopQuotes?.();
  stopQuotes = null;
  const symbols = armedSymbols();
  if (!symbols.length) {
    status = "offline";
    refreshBodies();
    return;
  }
  // Only symbols matter here; types are only used by the watchlist grouping.
  stopQuotes = startWatchQuotes(
    symbols.map((symbol) => ({ ticker: symbol, type: /USD[T]?$/.test(symbol) ? "crypto" : "stock", description: symbol })),
    {
      onQuote: (quote) => {
        lastQuote.set(quote.ticker, quote.price);
        const result = evaluateQuotes(alerts, [{ symbol: quote.ticker, price: quote.price }], lastSeen);
        alerts = result.alerts;
        lastSeen.clear();
        for (const [key, value] of result.lastSeen) lastSeen.set(key, value);
        if (result.fired.length) {
          saveAlerts(alerts);
          for (const firing of result.fired) {
            const message = alertMessage(firing);
            workspaceRef?.toast(message, "success");
            notifyAlert(`${firing.alert.symbol} alert`, message);
          }
        }
        refreshBodies();
      },
      onStatus: (next) => {
        status = next;
        refreshBodies();
      },
    },
  );
  refreshBodies();
}

/** The workspace whose toast surface reports firings. */
export function setAlertsWorkspace(ws: VelaWorkspace | null): void {
  workspaceRef = ws;
  if (ws) restartWatcher();
  else {
    stopQuotes?.();
    stopQuotes = null;
  }
}

/** The active cell's symbol: the default subject of a new alert. */
export function setAlertsCurrentSymbol(symbol: string | null): void {
  currentSymbol = (symbol ?? "").toUpperCase();
  refreshBodies();
}

/** Arm a level now (panel form and the chart's right-click menu share this). */
export function armPriceAlert(input: {
  symbol: string;
  price: number;
  direction: AlertDirection;
  note?: string;
}): PriceAlert | null {
  const alert = createAlert(input);
  if (!alert) return null;
  alerts = [alert, ...alerts.filter((row) => !(row.status === "armed"
    && row.symbol === alert.symbol
    && row.direction === alert.direction
    && row.price === alert.price))].slice(0, 100);
  saveAlerts(alerts);
  requestNotificationPermission();
  restartWatcher();
  workspaceRef?.toast(`Alert armed: ${alert.symbol} ${alert.direction} ${formatPrice(alert.price)}`, "info");
  return alert;
}

export function removePriceAlert(id: string): void {
  alerts = removeAlert(alerts, id);
  lastSeen.delete(id);
  saveAlerts(alerts);
  restartWatcher();
}

export function rearmPriceAlert(id: string): void {
  alerts = rearmAlert(alerts, id);
  saveAlerts(alerts);
  restartWatcher();
}

/** Read-only snapshot (tests and host chrome). */
export function alertsSnapshot(): PriceAlert[] {
  return alerts.map((alert) => ({ ...alert }));
}

function renderBody(body: HTMLElement): void {
  body.textContent = "";
  bodies.add(body);
  body.style.cssText = "display:flex;flex-direction:column;gap:6px;padding:6px 6px 10px;min-height:0;font-size:11px";

  const armed = alerts.filter((alert) => alert.status === "armed").length;
  const triggered = alerts.length - armed;

  const header = element("div", "display:flex;align-items:center;gap:6px");
  const badge = statusLabel(status);
  const statusNode = element("div", "flex:1;display:flex;align-items:center;font-size:9.5px;opacity:.6;" +
    "text-transform:uppercase;letter-spacing:.06em");
  statusNode.append(
    element("span", `display:inline-block;width:6px;height:6px;border-radius:50%;background:${badge.color};margin-right:5px`),
    element("span", "", badge.text),
  );
  statusNode.dataset.alertsStatus = "";
  const counts = element("div", "opacity:.6;font-size:9.5px", `${armed} armed · ${triggered} triggered`);
  header.append(statusNode, counts);

  // Arm form: direction, level, note.
  const form = element("div", "display:flex;flex-direction:column;gap:4px;padding:6px;border-radius:6px;" +
    "border:1px solid color-mix(in srgb, currentColor 20%, transparent)");
  const top = element("div", "display:flex;gap:4px;align-items:center");
  const subject = element("span", "font-weight:600;font-size:10px;letter-spacing:.02em",
    currentSymbol || "No symbol");
  subject.dataset.alertsSubject = "";
  const direction = element("select", "border:1px solid color-mix(in srgb, currentColor 25%, transparent);" +
    "border-radius:4px;background:transparent;color:inherit;font-size:10px;padding:2px 3px");
  direction.setAttribute("aria-label", "Alert direction");
  for (const value of ["above", "below"] as AlertDirection[]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value === "above" ? "Above" : "Below";
    option.style.color = "#111";
    direction.append(option);
  }
  direction.value = formDirection;
  direction.addEventListener("change", () => { formDirection = direction.value === "below" ? "below" : "above"; });
  const priceInput = document.createElement("input");
  priceInput.type = "text";
  priceInput.inputMode = "decimal";
  priceInput.setAttribute("aria-label", "Alert price");
  priceInput.placeholder = "Price";
  priceInput.dataset.alertsPriceInput = "";
  const live = currentSymbol ? lastQuote.get(currentSymbol) : undefined;
  if (live !== undefined) priceInput.value = String(live);
  priceInput.style.cssText = "flex:1;min-width:0;padding:3px 5px;border-radius:4px;" +
    "border:1px solid color-mix(in srgb, currentColor 25%, transparent);background:transparent;" +
    "color:inherit;font-size:10px;font-variant-numeric:tabular-nums";
  top.append(subject, direction, priceInput);

  const noteInput = document.createElement("input");
  noteInput.type = "text";
  noteInput.placeholder = "Note (optional)";
  noteInput.setAttribute("aria-label", "Alert note");
  noteInput.style.cssText = "width:100%;box-sizing:border-box;padding:3px 5px;border-radius:4px;" +
    "border:1px solid color-mix(in srgb, currentColor 25%, transparent);background:transparent;" +
    "color:inherit;font-size:10px";

  const error = element("div", "color:#ef4444;font-size:10px;min-height:12px", formError);
  error.dataset.alertsError = "";

  const armButton = element("button", "border:1px solid currentColor;border-radius:5px;padding:3px 8px;" +
    "font-size:10px;font-weight:600;cursor:pointer;background:color-mix(in srgb, currentColor 12%, transparent);color:inherit",
    "Arm alert");
  armButton.type = "button";
  armButton.dataset.alertsArm = "";
  armButton.addEventListener("click", () => {
    const price = Number(priceInput.value.replace(/[,\s]/g, ""));
    if (!currentSymbol) {
      formError = "Open a chart first.";
      renderBody(body);
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      formError = "Enter a price above zero.";
      renderBody(body);
      return;
    }
    formError = "";
    armPriceAlert({ symbol: currentSymbol, price, direction: formDirection, note: noteInput.value });
    renderBody(body);
  });
  form.append(top, noteInput, error, armButton);

  const list = element("div", "display:flex;flex-direction:column;gap:2px;overflow-y:auto;min-height:0");
  list.dataset.alertsList = "";
  if (!alerts.length) {
    const empty = element("p", "margin:8px 2px;opacity:.55;line-height:1.45",
      "No alerts yet. Arm a level above, or right-click the chart → “Alert above this price”.");
    list.append(empty);
  }
  for (const alert of alerts) {
    const row = element("div", "display:flex;flex-direction:column;gap:1px;padding:5px 6px;border-radius:6px;" +
      "border-left:2px solid " + (alert.status === "triggered" ? "#f59e0b" : alert.direction === "above" ? "#26a69a" : "#ef5350") +
      ";background:color-mix(in srgb, currentColor 4%, transparent)");
    row.dataset.alertRow = alert.id;
    row.dataset.alertStatus = alert.status;

    const main = element("div", "display:flex;align-items:baseline;gap:6px");
    const symbol = element("span", "font-weight:600;font-size:10.5px", alert.symbol);
    const arrow = element("span", "opacity:.7", alert.direction === "above" ? "↥" : "↧");
    const level = element("span", "flex:1;font-variant-numeric:tabular-nums;font-size:10.5px", formatPrice(alert.price));
    main.append(symbol, arrow, level);

    const sub = element("div", "display:flex;align-items:baseline;gap:6px;opacity:.6;font-size:9.5px");
    const when = alert.status === "triggered" && alert.triggeredAt
      ? `hit ${alert.triggeredPrice !== undefined ? formatPrice(alert.triggeredPrice) : ""} ${new Date(alert.triggeredAt).toLocaleTimeString()}`
      : alert.note || `armed ${new Date(alert.createdAt).toLocaleTimeString()}`;
    sub.append(element("span", "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", when));

    const actions = element("div", "display:flex;gap:4px;align-items:center");
    if (alert.status === "triggered") {
      const again = element("button", "border:1px solid color-mix(in srgb, currentColor 30%, transparent);" +
        "border-radius:4px;padding:1px 5px;font-size:9.5px;background:transparent;color:inherit;cursor:pointer", "Re-arm");
      again.type = "button";
      again.dataset.alertRearm = "";
      again.addEventListener("click", () => { rearmPriceAlert(alert.id); renderBody(body); });
      actions.append(again);
    }
    const remove = element("button", "border:0;background:transparent;color:inherit;opacity:.5;" +
      "cursor:pointer;font-size:12px;line-height:1;padding:0 2px", "×");
    remove.type = "button";
    remove.title = "Delete alert";
    remove.setAttribute("aria-label", `Delete alert ${alert.symbol} ${alert.direction} ${formatPrice(alert.price)}`);
    remove.dataset.alertRemove = "";
    remove.addEventListener("click", () => { removePriceAlert(alert.id); renderBody(body); });
    actions.append(remove);

    row.append(main, sub, actions);
    list.append(row);
  }

  body.append(header, form, list);
}

function refreshBodies(): void {
  for (const body of bodies) renderBody(body);
}

let registered = false;

/** Registers the panel and the chart's right-click alert actions, once. */
export function ensureAlertsPanel(): void {
  if (registered) return;
  registered = true;
  registerIcon(ICON_ID, ALERTS_ICON);
  registerSidePanel({
    id: PANEL_ID,
    title: "Alerts",
    icon: ICON_ID,
    order: 38,
    width: PANEL_SIZE,
    resizable: true,
    minWidth: 240,
    maxWidth: 440,
    placement: "column",
    mount: (_ctx, body): SidePanelHandle => {
      renderBody(body);
      return {
        destroy: () => {
          bodies.delete(body);
          body.textContent = "";
        },
      };
    },
  });

  // Right-clicking the chart arms a level at the cursor.
  for (const direction of ["above", "below"] as AlertDirection[]) {
    registerWidgetAction({
      id: `vibe.alerts.arm.${direction}`,
      target: "context:body",
      label: direction === "above" ? "Alert above this price" : "Alert below this price",
      order: -50,
      when: (ctx) => typeof ctx.pointer?.price === "number" && Number.isFinite(ctx.pointer.price),
      run: (ctx) => {
        const price = ctx.pointer?.price;
        if (typeof price !== "number" || !Number.isFinite(price)) return;
        const symbol = ctx.symbol?.split(":").pop()?.toUpperCase() ?? "";
        armPriceAlert({ symbol, price, direction, note: "" });
      },
    });
  }
}

export function removeAlertsPanel(): void {
  if (!registered) return;
  registered = false;
  unregisterSidePanel(PANEL_ID);
  unregisterWidgetAction("vibe.alerts.arm.above");
  unregisterWidgetAction("vibe.alerts.arm.below");
  stopQuotes?.();
  stopQuotes = null;
  bodies.clear();
}
