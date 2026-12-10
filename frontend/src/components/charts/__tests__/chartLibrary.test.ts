import { describe, expect, it } from "vitest";
import { PineTS } from "pinets";
import { CHART_LIBRARY, CHART_LIBRARY_CATEGORIES, filterChartLibrary, isStrategyScript } from "../chartLibrary";

/** Deterministic oscillating series: enough structure for every study to compute. */
function syntheticBars(count = 180) {
  const start = Date.UTC(2025, 0, 1);
  return Array.from({ length: count }, (_, index) => {
    const trend = 100 + index * 0.08;
    const wave = Math.sin(index / 9) * 6 + Math.sin(index / 31) * 3;
    const open = trend + wave;
    const close = trend + Math.sin((index + 1) / 9) * 6 + Math.sin((index + 1) / 31) * 3;
    return {
      openTime: start + index * 86_400_000,
      open,
      high: Math.max(open, close) + 1.2,
      low: Math.min(open, close) - 1.2,
      close,
      volume: 1_000 + ((index * 37) % 500),
    };
  });
}

describe("chart indicator library", () => {
  it("has unique ids and names, valid categories, and a v5 header", () => {
    const ids = CHART_LIBRARY.map((entry) => entry.id);
    const names = CHART_LIBRARY.map((entry) => entry.name);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
    for (const entry of CHART_LIBRARY) {
      expect(entry.script.startsWith("//@version=5")).toBe(true);
      expect(CHART_LIBRARY_CATEGORIES).toContain(entry.category as (typeof CHART_LIBRARY_CATEGORIES)[number]);
      expect(entry.description.length).toBeGreaterThan(10);
    }
  });

  it("covers every category, studies and strategies alike", () => {
    for (const category of CHART_LIBRARY_CATEGORIES) {
      expect(CHART_LIBRARY.some((entry) => entry.category === category)).toBe(true);
    }
    const strategies = CHART_LIBRARY.filter((entry) => isStrategyScript(entry.script));
    expect(strategies.length).toBeGreaterThanOrEqual(5);
    expect(CHART_LIBRARY.some((entry) => entry.script.includes("alertcondition("))).toBe(true);
  });

  // The gate: every shipped script really compiles and runs on PineTS.
  it("executes every study on synthetic bars without throwing", async () => {
    const bars = syntheticBars();
    for (const entry of CHART_LIBRARY) {
      if (isStrategyScript(entry.script)) continue;
      const pine = new PineTS(bars, "TEST", "1D");
      const context = await pine.run(entry.script);
      expect(context, entry.id).toBeTruthy();
      expect(Number(context.length), entry.id).toBeGreaterThan(0);
      expect(context.warnings.filter((warning) => /error/i.test(warning.message)), entry.id).toEqual([]);
    }
  }, 120_000);

  it("executes every strategy and produces a broker state", async () => {
    const bars = syntheticBars(220);
    for (const entry of CHART_LIBRARY) {
      if (!isStrategyScript(entry.script)) continue;
      const pine = new PineTS(bars, "TEST", "1D");
      const context = await pine.run(entry.script);
      expect(context.strategy, entry.id).toBeTruthy();
      expect(Number.isFinite(Number(context.strategy!.initial_capital)), entry.id).toBe(true);
    }
  }, 120_000);

  it("searches names, ids, categories and descriptions case-insensitively", () => {
    expect(filterChartLibrary(" RSI ").map(({ id }) => id)).toEqual(expect.arrayContaining(["rsi", "rsi-divergence"]));
    expect(filterChartLibrary("volatility").every(({ category }) => category === "Volatility")).toBe(true);
    expect(filterChartLibrary("supertrend").map(({ id }) => id)).toEqual(expect.arrayContaining(["supertrend", "supertrend-strategy"]));
    expect(filterChartLibrary("no such study")).toEqual([]);
    expect(filterChartLibrary("")).toHaveLength(CHART_LIBRARY.length);
  });
});
