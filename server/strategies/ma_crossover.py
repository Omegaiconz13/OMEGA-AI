import logging
from typing import Optional
from strategies.base import StrategyBase
from backtest import fetch_history

logger = logging.getLogger("strategy_ma_crossover")


class MaCrossover(StrategyBase):
    name = "MA Crossover"
    description = "Buy when fast MA crosses above slow MA, sell when it crosses below"
    default_params = {
        "fast_period": 10,
        "slow_period": 30,
        "risk_pct": 2.0,
    }

    def __init__(self, strategy_id: str, params: dict):
        super().__init__(strategy_id, params)
        self.fast_period = self.params.get("fast_period", 10)
        self.slow_period = self.params.get("slow_period", 30)
        self.risk_pct = self.params.get("risk_pct", 2.0)
        self._prev_fast = None
        self._prev_slow = None

    async def on_bar(self, bar: dict) -> Optional[dict]:
        data = fetch_history(self.symbol, self.timeframe, self.slow_period + 5)
        if not data or len(data) < self.slow_period:
            return None

        closes = [c["close"] for c in data]
        fast_ma = sum(closes[-self.fast_period:]) / self.fast_period
        slow_ma = sum(closes[-self.slow_period:]) / self.slow_period

        signal = None
        if self._prev_fast is not None and self._prev_slow is not None:
            if self._prev_fast <= self._prev_slow and fast_ma > slow_ma:
                signal = {
                    "action": "BUY",
                    "symbol": self.symbol,
                    "risk_pct": self.risk_pct,
                    "reason": f"MA crossover: fast {fast_ma:.2f} crossed above slow {slow_ma:.2f}",
                }
            elif self._prev_fast >= self._prev_slow and fast_ma < slow_ma:
                signal = {
                    "action": "SELL",
                    "symbol": self.symbol,
                    "risk_pct": self.risk_pct,
                    "reason": f"MA crossover: fast {fast_ma:.2f} crossed below slow {slow_ma:.2f}",
                }

        self._prev_fast = fast_ma
        self._prev_slow = slow_ma
        return signal
