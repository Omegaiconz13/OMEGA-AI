export const INTERVAL_MS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1H": 3_600_000,
  "4H": 14_400_000,
  "1D": 86_400_000,
  "1W": 604_800_000,
  "1M": 2_592_000_000,
};

export function timeframeMilliseconds(interval: string): number {
  return INTERVAL_MS[interval] ?? INTERVAL_MS["1H"];
}

export function candleCloseAt(openTime: number, interval: string): number {
  return openTime + timeframeMilliseconds(interval);
}

export function formatCountdown(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, "0")).join(":");
}

export type ManualTradeInputs = { entry: number; stop: number; target: number; quantity: number; price: number };
export type TradeMetrics = { risk: number; pnl: number; rewardRisk: number };

export function manualTradeMetrics(input: ManualTradeInputs): TradeMetrics | null {
  const { entry, stop, target, quantity, price } = input;
  if (![entry, stop, target, quantity, price].every(Number.isFinite)
    || entry <= 0 || stop <= 0 || target <= entry || stop >= entry || quantity <= 0) return null;
  return {
    risk: (entry - stop) * quantity,
    pnl: (price - entry) * quantity,
    rewardRisk: (target - entry) / (entry - stop),
  };
}
