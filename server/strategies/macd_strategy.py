import logging
from typing import Optional
from strategies.base import StrategyBase
from backtest import fetch_history

logger = logging.getLogger("strategy_macd")


def ema(values: list[float], period: int) -> list[float]:
    if not values:
        return []
    k = 2.0 / (period + 1)
    result = [values[0]]
    for v in values[1:]:
        result.append(v * k + result[-1] * (1 - k))
    return result


class MacdStrategy(StrategyBase):
    name = "MACD Crossover"
    description = "Buy when MACD crosses above signal line, sell when it crosses below"
    default_params = {
        "fast_period": 12,
        "slow_period": 26,
        "signal_period": 9,
        "risk_pct": 2.0,
    }

    def __init__(self, strategy_id: str, params: dict):
        super().__init__(strategy_id, params)
        self.fast_period = self.params.get("fast_period", 12)
        self.slow_period = self.params.get("slow_period", 26)
        self.signal_period = self.params.get("signal_period", 9)
        self.risk_pct = self.params.get("risk_pct", 2.0)
        self._prev_macd = None
        self._prev_signal = None

    async def on_bar(self, bar: dict) -> Optional[dict]:
        data = fetch_history(self.symbol, self.timeframe, self.slow_period + self.signal_period + 10)
        if not data or len(data) < self.slow_period + self.signal_period:
            return None

        closes = [c["close"] for c in data]
        fast_ema = ema(closes, self.fast_period)
        slow_ema = ema(closes, self.slow_period)
        if len(fast_ema) < self.fast_period or len(slow_ema) < self.slow_period:
            return None

        macd_line = [f - s for f, s in zip(fast_ema, slow_ema)]
        signal_line = ema(macd_line, self.signal_period)

        if len(macd_line) < 2 or len(signal_line) < 2:
            return None

        macd_val = macd_line[-1]
        signal_val = signal_line[-1]
        if self._prev_macd is None or self._prev_signal is None:
            self._prev_macd = macd_val
            self._prev_signal = signal_val
            return None

        signal = None
        if self._prev_macd <= self._prev_signal and macd_val > signal_val:
            signal = {
                "action": "BUY",
                "symbol": self.symbol,
                "risk_pct": self.risk_pct,
                "reason": f"MACD crossed above signal line ({macd_val:.2f} > {signal_val:.2f})",
            }
        elif self._prev_macd >= self._prev_signal and macd_val < signal_val:
            signal = {
                "action": "SELL",
                "symbol": self.symbol,
                "risk_pct": self.risk_pct,
                "reason": f"MACD crossed below signal line ({macd_val:.2f} < {signal_val:.2f})",
            }

        self._prev_macd = macd_val
        self._prev_signal = signal_val
        return signal
