import { beforeEach, describe, expect, it } from "vitest";
import {
  ALERTS_STORAGE_KEY,
  alertMessage,
  createAlert,
  crossed,
  evaluateQuotes,
  loadAlerts,
  rearmAlert,
  removeAlert,
  sanitizeAlert,
  saveAlerts,
  type PriceAlert,
} from "../chartAlerts";

beforeEach(() => {
  localStorage.clear();
});

const alert = (over: Partial<PriceAlert> = {}): PriceAlert => ({
  id: "a1",
  symbol: "BTCUSDT",
  price: 100,
  direction: "above",
  note: "",
  status: "armed",
  createdAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

describe("price alert model", () => {
  it("validates and sanitizes alert input", () => {
    expect(createAlert({ symbol: " btcusdt ", price: 100, direction: "above" })).toMatchObject({
      symbol: "BTCUSDT",
      price: 100,
      status: "armed",
    });
    expect(createAlert({ symbol: "", price: 100, direction: "above" })).toBeNull();
    expect(createAlert({ symbol: "BTCUSDT", price: 0, direction: "above" })).toBeNull();
    expect(sanitizeAlert({ symbol: "ethusdt", price: "12.5", direction: "below", note: 42 })).toMatchObject({
      symbol: "ETHUSDT",
      price: 12.5,
      direction: "below",
      note: "",
    });
    expect(sanitizeAlert({ symbol: "BTCUSDT", price: -1, direction: "above" })).toBeNull();
    expect(sanitizeAlert({ symbol: "BTCUSDT", price: 1, direction: "sideways" })).toBeNull();
  });

  it("persists, reloads, removes and re-arms", () => {
    const armed = alert();
    saveAlerts([armed, alert({ id: "a2", status: "triggered", triggeredAt: "2026-01-02T00:00:00.000Z" })]);
    expect(loadAlerts()).toHaveLength(2);
    expect(loadAlerts()[1]!.status).toBe("triggered");

    expect(removeAlert(loadAlerts(), "a1").map((row) => row.id)).toEqual(["a2"]);
    const rearmed = rearmAlert(loadAlerts(), "a2")[1]!;
    expect(rearmed.status).toBe("armed");
    expect(rearmed.triggeredAt).toBeUndefined();

    localStorage.setItem(ALERTS_STORAGE_KEY, "{broken");
    expect(loadAlerts()).toEqual([]);
  });

  it("fires only on a crossing, not on the first quote past the level", () => {
    expect(crossed({ direction: "above", price: 100 }, null, 101)).toBe(false);
    expect(crossed({ direction: "above", price: 100 }, 99, 100)).toBe(true);
    expect(crossed({ direction: "above", price: 100 }, 100, 101)).toBe(false);
    expect(crossed({ direction: "above", price: 100 }, 101, 100)).toBe(false);
    expect(crossed({ direction: "below", price: 100 }, 101, 100)).toBe(true);
    expect(crossed({ direction: "below", price: 100 }, 99, 98)).toBe(false);
  });

  it("primes the baseline, fires once, and drops the baseline", () => {
    const seen = new Map<string, number>();
    const armed = [alert()];

    const primed = evaluateQuotes(armed, [{ symbol: "BTCUSDT", price: 98 }], seen);
    expect(primed.fired).toEqual([]);
    expect(primed.lastSeen.get("a1")).toBe(98);

    const fired = evaluateQuotes(primed.alerts, [{ symbol: "BTCUSDT", price: 101 }], primed.lastSeen);
    expect(fired.fired).toHaveLength(1);
    expect(fired.alerts[0]!.status).toBe("triggered");
    expect(fired.alerts[0]!.triggeredPrice).toBe(101);
    expect(fired.lastSeen.has("a1")).toBe(false);

    const again = evaluateQuotes(fired.alerts, [{ symbol: "BTCUSDT", price: 105 }], fired.lastSeen);
    expect(again.fired).toEqual([]);
  });

  it("ignores quotes for other symbols and triggered alerts", () => {
    const seen = new Map([["a1", 99]]);
    const result = evaluateQuotes(
      [alert(), alert({ id: "a2", status: "triggered" })],
      [{ symbol: "ETHUSDT", price: 200 }],
      seen,
    );
    expect(result.fired).toEqual([]);
    expect(result.alerts[0]!.status).toBe("armed");
  });

  it("describes a firing for a toast", () => {
    expect(alertMessage({ alert: alert({ note: "take profit" }), price: 101.5 })).toContain("BTCUSDT above 100");
    expect(alertMessage({ alert: alert(), price: 101.5 })).toContain("now 101.5");
  });
});
