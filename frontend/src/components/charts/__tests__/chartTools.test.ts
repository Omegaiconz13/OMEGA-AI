import { describe, expect, it } from "vitest";
import { candleCloseAt, formatCountdown, manualTradeMetrics, timeframeMilliseconds } from "../chartTools";

describe("chart tools", () => {
  it("uses the selected interval from the latest candle open for its close time", () => {
    expect(timeframeMilliseconds("1H")).toBe(3_600_000);
    expect(candleCloseAt(1_700_000_000_000, "1H")).toBe(1_700_003_600_000);
  });

  it("formats a non-negative countdown as hours, minutes and seconds", () => {
    expect(formatCountdown(3_661_000)).toBe("01:01:01");
    expect(formatCountdown(-1000)).toBe("00:00:00");
  });

  it("computes manual long-trade risk and unrealized P&L from replay price", () => {
    expect(manualTradeMetrics({ entry: 100, stop: 95, target: 110, quantity: 4, price: 106 })).toEqual({
      risk: 20,
      pnl: 24,
      rewardRisk: 2,
    });
  });

  it("returns null metrics until the manual inputs are valid", () => {
    expect(manualTradeMetrics({ entry: 0, stop: 0, target: 0, quantity: 0, price: 100 })).toBeNull();
    expect(manualTradeMetrics({ entry: 100, stop: 101, target: 110, quantity: 1, price: 100 })).toBeNull();
  });
});
