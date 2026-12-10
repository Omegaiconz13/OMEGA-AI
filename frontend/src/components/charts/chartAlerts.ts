/**
 * Price alerts: a level watched on the live feed, armed per symbol.
 *
 * The model is deliberately small and pure — an alert is a level plus a
 * direction, and firing is a crossing test against the previous quote — so the
 * panel, the context menu and the tests agree on exactly one rule:
 *
 *   "above" fires when the price moves from below the level to at or above it;
 *   "below" fires when it moves from above to at or below.
 *
 * A quote that lands on a level without crossing it (the first one after a
 * reload, a level already inside the spread) only primes the alert, so a bot
 * does not fire a wall of alerts on the first tick.
 */
export type AlertDirection = "above" | "below";

export interface PriceAlert {
  id: string;
  symbol: string;
  price: number;
  direction: AlertDirection;
  note: string;
  status: "armed" | "triggered";
  createdAt: string;
  triggeredAt?: string;
  triggeredPrice?: number;
}

export const ALERTS_STORAGE_KEY = "omega.vela.alerts.v1";

const MAX_ALERTS = 100;

export function newAlertId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeAlert(value: unknown): PriceAlert | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const symbol = typeof row.symbol === "string" ? row.symbol.trim().toUpperCase() : "";
  const price = Number(row.price);
  const direction = row.direction === "below" ? "below" : row.direction === "above" ? "above" : null;
  if (!symbol || !direction || !Number.isFinite(price) || price <= 0) return null;
  return {
    id: typeof row.id === "string" && row.id ? row.id : newAlertId(),
    symbol,
    price,
    direction,
    note: typeof row.note === "string" ? row.note.slice(0, 120) : "",
    status: row.status === "triggered" ? "triggered" : "armed",
    createdAt: typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString(),
    ...(typeof row.triggeredAt === "string" ? { triggeredAt: row.triggeredAt } : {}),
    ...(Number.isFinite(Number(row.triggeredPrice)) ? { triggeredPrice: Number(row.triggeredPrice) } : {}),
  };
}

export function loadAlerts(): PriceAlert[] {
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { alerts?: unknown })?.alerts;
    if (!Array.isArray(list)) return [];
    return list.map(sanitizeAlert).filter((alert): alert is PriceAlert => alert !== null).slice(0, MAX_ALERTS);
  } catch {
    return [];
  }
}

export function saveAlerts(alerts: PriceAlert[]): void {
  try {
    localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify({ version: 1, alerts: alerts.slice(0, MAX_ALERTS) }));
  } catch {
    // Private mode: alerts still work for the session.
  }
}

export function createAlert(input: {
  symbol: string;
  price: number;
  direction: AlertDirection;
  note?: string;
}): PriceAlert | null {
  const symbol = input.symbol.trim().toUpperCase();
  if (!symbol || !Number.isFinite(input.price) || input.price <= 0) return null;
  return {
    id: newAlertId(),
    symbol,
    price: input.price,
    direction: input.direction,
    note: (input.note ?? "").trim().slice(0, 120),
    status: "armed",
    createdAt: new Date().toISOString(),
  };
}

export function removeAlert(alerts: PriceAlert[], id: string): PriceAlert[] {
  return alerts.filter((alert) => alert.id !== id);
}

export function rearmAlert(alerts: PriceAlert[], id: string): PriceAlert[] {
  return alerts.map((alert) => alert.id === id
    ? { ...alert, status: "armed", triggeredAt: undefined, triggeredPrice: undefined }
    : alert);
}

/** Crossed the level on this tick? `previous` null means "no baseline yet". */
export function crossed(alert: Pick<PriceAlert, "direction" | "price">, previous: number | null, price: number): boolean {
  if (previous === null || !Number.isFinite(previous) || !Number.isFinite(price)) return false;
  return alert.direction === "above"
    ? previous < alert.price && price >= alert.price
    : previous > alert.price && price <= alert.price;
}

export interface Quote {
  symbol: string;
  price: number;
}

export interface AlertFiring {
  alert: PriceAlert;
  price: number;
}

export interface EvaluationResult {
  alerts: PriceAlert[];
  fired: AlertFiring[];
  /** Last quote per alert id, for the next crossing test. */
  lastSeen: Map<string, number>;
}

/**
 * One quote pass over every armed alert. Mutates nothing the caller owns: a
 * fired alert comes back in both `alerts` (triggered) and `fired` (for the
 * host's toast/notification), and `lastSeen` carries the baselines forward.
 */
export function evaluateQuotes(
  alerts: PriceAlert[],
  quotes: Quote[],
  lastSeen: Map<string, number>,
  now: () => string = () => new Date().toISOString(),
): EvaluationResult {
  const bySymbol = new Map<string, number>();
  for (const quote of quotes) bySymbol.set(quote.symbol.toUpperCase(), quote.price);
  const fired: AlertFiring[] = [];
  const nextSeen = new Map(lastSeen);
  const next = alerts.map((alert) => {
    const price = bySymbol.get(alert.symbol);
    if (price === undefined) return alert;
    const previous = lastSeen.get(alert.id) ?? null;
    nextSeen.set(alert.id, price);
    if (alert.status !== "armed" || !crossed(alert, previous, price)) return alert;
    const triggered: PriceAlert = {
      ...alert,
      status: "triggered",
      triggeredAt: now(),
      triggeredPrice: price,
    };
    fired.push({ alert: triggered, price });
    return triggered;
  });
  if (fired.length) {
    // A triggered alert drops its baseline so a later re-arm starts clean.
    for (const { alert } of fired) nextSeen.delete(alert.id);
  }
  return { alerts: next, fired, lastSeen: nextSeen };
}

/** Human line for a toast: `BTCUSDT above 100,000 – "take profit"`. */
export function alertMessage(firing: AlertFiring): string {
  const { alert, price } = firing;
  const level = alert.price.toLocaleString(undefined, { maximumFractionDigits: 8 });
  const at = price.toLocaleString(undefined, { maximumFractionDigits: 8 });
  return `${alert.symbol} ${alert.direction} ${level} — now ${at}${alert.note ? ` (${alert.note})` : ""}`;
}

/** Browser notification where the platform offers one; never throws. */
export function notifyAlert(title: string, body: string): void {
  try {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch {
    // Notifications are a nicety; the toast is the contract.
  }
}

/** Ask once, from a user gesture (arming an alert), and ignore refusal. */
export function requestNotificationPermission(): void {
  try {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default") void Notification.requestPermission();
  } catch {
    // Older Safari: no permission prompt, no notifications.
  }
}
