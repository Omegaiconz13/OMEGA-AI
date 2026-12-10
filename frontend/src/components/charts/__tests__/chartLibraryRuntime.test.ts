import { describe, expect, it } from "vitest";
import { PineTS } from "pinets";
import { CHART_LIBRARY, isStrategyScript } from "../chartLibrary";

/**
 * A catalog script the runtime cannot compile is a dead menu row, so every entry
 * is executed here through PineTS itself — the same engine the chart runs — before
 * it can ship. The bars are synthetic: deterministic, trending and volatile enough
 * that every study produces more than its warm-up stretch.
 */
const BAR_COUNT = 300;

function syntheticBars(count = BAR_COUNT) {
  const start = Date.UTC(2024, 0, 1);
  const bars: Array<Record<string, number>> = [];
  let previous = 100;
  for (let i = 0; i < count; i += 1) {
    const drift = Math.sin(i / 9) * 1.4 + Math.cos(i / 31) * 0.8;
    const open = previous;
    const close = Math.max(1, open + drift);
    const openTime = start + i * 86_400_000;
    bars.push({
      openTime,
      closeTime: openTime + 86_400_000,
      open,
      high: Math.max(open, close) + Math.abs(Math.sin(i / 5)) * 0.9,
      low: Math.min(open, close) - Math.abs(Math.cos(i / 7)) * 0.9,
      close,
      volume: 1_000 + (i % 17) * 37,
    });
    previous = close;
  }
  return bars;
}

const bars = syntheticBars();

// PineTS reads its own plot bundle out of the run result; only the numeric
// series matter here, and the runtime keeps its drawings under `__*__` keys.
function numericSeries(plots: Record<string, unknown>): number[][] {
  return Object.entries(plots)
    .filter(([key]) => !key.startsWith("__"))
    .map(([, value]) => {
      const data = (value as { data?: Array<{ value?: number | null }> })?.data ?? [];
      return data.map((point) => point.value).filter((point): point is number => typeof point === "number");
    });
}

describe("Pine chart library", () => {
  it.each(CHART_LIBRARY.map((entry) => [entry.name, entry] as const))(
    "%s compiles and computes through PineTS",
    async (_name, entry) => {
      const pine = new PineTS(bars, "TEST", "1D", BAR_COUNT);
      const result = await pine.run(entry.script);
      const series = numericSeries(result.plots as Record<string, unknown>);

      if (isStrategyScript(entry.script)) {
        // A strategy that never fills is a menu row that teaches nothing: the
        // broker ledger on these bars must contain at least one round trip.
        const ledger = result.strategy?.closedtrades ?? [];
        expect(Array.isArray(ledger)).toBe(true);
        expect(ledger.length).toBeGreaterThan(0);
        return;
      }

      expect(series.length).toBeGreaterThan(0);
      expect(series.some((values) => values.length > 0)).toBe(true);
    },
    60_000,
  );

  it("groups every entry under a known category", () => {
    const categories = new Set(CHART_LIBRARY.map((entry) => entry.category));
    expect([...categories].sort()).toEqual(["Momentum", "Strategies", "Trend", "Volatility", "Volume"]);
  });

  it("identifies strategy scripts and leaves studies alone", () => {
    expect(isStrategyScript('//@version=5\nstrategy("Demo")\n')).toBe(true);
    expect(isStrategyScript('//@version=5\nindicator("Demo")\nmyStrategy = 1\n')).toBe(false);
  });
});
