import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ui = vi.hoisted(() => ({
  panel: null as any,
  actions: [] as Array<{ id: string; target: string; label: string; run: (ctx: any) => void }>,
  quotes: null as { onQuote: (quote: any) => void; onStatus?: (status: string) => void } | null,
  toasts: [] as Array<{ message: string; kind?: string }>,
}));

vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: vi.fn() }));
vi.mock("@luxalgo/vela/plugin", () => ({
  registerSidePanel: vi.fn((descriptor: { mount: any }) => { ui.panel = descriptor.mount; }),
  unregisterSidePanel: vi.fn(),
  registerWidgetAction: vi.fn((action: any) => { ui.actions.push(action); }),
  unregisterWidgetAction: vi.fn(),
}));
vi.mock("../watchlistQuotes", () => ({
  startWatchQuotes: vi.fn((_items: unknown, handlers: any) => {
    ui.quotes = handlers;
    return vi.fn();
  }),
}));

import {
  alertsSnapshot,
  armPriceAlert,
  ensureAlertsPanel,
  removePriceAlert,
  removeAlertsPanel,
  setAlertsCurrentSymbol,
  setAlertsWorkspace,
} from "../VelaAlertsPanel";
import { ALERTS_STORAGE_KEY, loadAlerts } from "../chartAlerts";

function mountBody(): HTMLElement {
  const host = document.createElement("div");
  ui.panel({}, host, {
    slot: document.createElement("div"),
    setTitle: vi.fn(),
    maximized: false,
    setMaximized: vi.fn(),
    close: vi.fn(),
  });
  return host;
}

function setInput(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  localStorage.clear();
  ui.panel = null;
  ui.actions = [];
  ui.quotes = null;
  ui.toasts = [];
  setAlertsWorkspace(null);
  for (const alert of alertsSnapshot()) removePriceAlert(alert.id);
  setAlertsCurrentSymbol(null);
  setAlertsWorkspace({
    toast: (message: string, kind?: string) => { ui.toasts.push({ message, kind }); },
  } as any);
});

afterEach(() => {
  removeAlertsPanel();
  document.body.textContent = "";
});

describe("alerts panel", () => {
  it("renders the empty state with the active symbol as the subject", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("btcusdt");
    const host = mountBody();
    expect(host.textContent).toContain("No alerts yet");
    expect(host.querySelector("[data-alerts-subject]")!.textContent).toBe("BTCUSDT");
  });

  it("arms an alert from the form, lists it and persists it", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("BTCUSDT");
    const host = mountBody();
    setInput(host.querySelector<HTMLInputElement>("[data-alerts-price-input]")!, "100000");
    host.querySelector<HTMLButtonElement>("[data-alerts-arm]")!.click();

    const row = host.querySelector("[data-alert-row]")!;
    expect(row.getAttribute("data-alert-status")).toBe("armed");
    expect(row.textContent).toContain("BTCUSDT");
    expect(loadAlerts()).toHaveLength(1);
    expect(localStorage.getItem(ALERTS_STORAGE_KEY)).toContain("100000");
    expect(ui.toasts.at(-1)!.message).toContain("Alert armed");
  });

  it("refuses a bad price with a visible error", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("BTCUSDT");
    const host = mountBody();
    setInput(host.querySelector<HTMLInputElement>("[data-alerts-price-input]")!, "0");
    host.querySelector<HTMLButtonElement>("[data-alerts-arm]")!.click();
    expect(host.querySelector("[data-alerts-error]")!.textContent).toContain("price above zero");
    expect(ui.quotes).toBeNull();
  });

  it("fires on a crossing: toast, triggered row with the price it hit", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("BTCUSDT");
    const host = mountBody();
    setInput(host.querySelector<HTMLInputElement>("[data-alerts-price-input]")!, "100");
    host.querySelector<HTMLButtonElement>("[data-alerts-arm]")!.click();

    ui.quotes!.onQuote({ ticker: "BTCUSDT", price: 98, source: "binance", live: true, at: 1 });
    expect(host.querySelector("[data-alert-row]")!.getAttribute("data-alert-status")).toBe("armed");
    ui.quotes!.onQuote({ ticker: "BTCUSDT", price: 101, source: "binance", live: true, at: 2 });

    const row = host.querySelector("[data-alert-row]")!;
    expect(row.getAttribute("data-alert-status")).toBe("triggered");
    expect(row.textContent).toContain("hit 101");
    expect(ui.toasts.at(-1)!.message).toContain("BTCUSDT above 100");
    expect(ui.toasts.at(-1)!.kind).toBe("success");
  });

  it("re-arms and deletes", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("BTCUSDT");
    const host = mountBody();
    setInput(host.querySelector<HTMLInputElement>("[data-alerts-price-input]")!, "100");
    host.querySelector<HTMLButtonElement>("[data-alerts-arm]")!.click();
    ui.quotes!.onQuote({ ticker: "BTCUSDT", price: 98, source: "binance", live: true, at: 1 });
    ui.quotes!.onQuote({ ticker: "BTCUSDT", price: 101, source: "binance", live: true, at: 2 });
    host.querySelector("[data-alert-row]")!.querySelector<HTMLButtonElement>("[data-alert-rearm]")!.click();
    expect(host.querySelector("[data-alert-row]")!.getAttribute("data-alert-status")).toBe("armed");

    host.querySelector("[data-alert-row]")!.querySelector<HTMLButtonElement>("[data-alert-remove]")!.click();
    expect(host.querySelector("[data-alert-row]")).toBeNull();
    expect(loadAlerts()).toEqual([]);
  });

  it("arms from the chart's right-click actions at the pointer price", () => {
    ensureAlertsPanel();
    const above = ui.actions.find((action) => action.id === "vibe.alerts.arm.above")!;
    const below = ui.actions.find((action) => action.id === "vibe.alerts.arm.below")!;
    expect(above.target).toBe("context:body");
    above.run({ pointer: { price: 12345.5 }, symbol: "BINANCE:BTCUSDT" });
    below.run({ pointer: { price: 12000 }, symbol: "BINANCE:BTCUSDT" });
    const snapshot = alertsSnapshot();
    expect(snapshot).toHaveLength(2);
    expect(snapshot[0]).toMatchObject({ symbol: "BTCUSDT", price: 12000, direction: "below" });
    expect(ui.toasts.filter((toast) => toast.message.includes("Alert armed"))).toHaveLength(2);
  });

  it("keeps the list when the panel closes and reopens", () => {
    ensureAlertsPanel();
    setAlertsCurrentSymbol("ETHUSDT");
    let host = mountBody();
    setInput(host.querySelector<HTMLInputElement>("[data-alerts-price-input]")!, "2000");
    host.querySelector<HTMLButtonElement>("[data-alerts-arm]")!.click();
    ui.panel.destroy?.();
    host = mountBody();
    expect(host.querySelector("[data-alert-row]")).not.toBeNull();
    expect(host.querySelector("[data-alert-row]")!.textContent).toContain("ETHUSDT");
  });
});
