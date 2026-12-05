import { describe, expect, it } from "vitest";
import { CHART_LIBRARY, filterChartLibrary } from "../chartLibrary";

describe("chart indicator library", () => {
  it("ships editable Pine examples across common categories", () => {
    expect(CHART_LIBRARY.map(({ category }) => category)).toEqual(expect.arrayContaining(["Trend", "Momentum", "Volatility"]));
    expect(CHART_LIBRARY.every(({ script }) => script.startsWith("//@version=5"))).toBe(true);
  });

  it("searches indicator names, categories, and descriptions case-insensitively", () => {
    expect(filterChartLibrary(" RSI ").map(({ id }) => id)).toEqual(["rsi"]);
    expect(filterChartLibrary("volatility").map(({ id }) => id)).toEqual(["bollinger", "atr"]);
    expect(filterChartLibrary("no such study")).toEqual([]);
  });
});
