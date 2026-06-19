import logging
from typing import Optional
from strategies.base import StrategyBase
from backtest import fetch_history

logger = logging.getLogger("strategy_rsi")


def calc_rsi(closes: list[float], period: int = 14) -> Optional[float]:
    if len(closes) < period + 1:
        return None
    deltas = [closes[i] - closes[i - 1] for i in range(1, len(closes))]
    gains = [d if d > 0 else 0 for d in deltas]
    losses = [-d if d < 0 else 0 for d in deltas]
    avg_gain = sum(gains[-period:]) / period
    avg_loss = sum(losses[-period:]) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


class RsiStrategy(StrategyBase):
    name = "RSI Mean Reversion"
    description = "Buy when RSI is oversold, sell when RSI is overbought"
    default_params = {
        "rsi_period": 14,
        "oversold": 30,
        "overbought": 70,
        "risk_pct": 2.0,
    }

    def __init__(self, strategy_id: str, params: dict):
        super().__init__(strategy_id, params)
        self.rsi_period = self.params.get("rsi_period", 14)
        self.oversold = self.params.get("oversold", 30)
        self.overbought = self.params.get("overbought", 70)
        self.risk_pct = self.params.get("risk_pct", 2.0)
        self._last_rsi = None

    async def on_bar(self, bar: dict) -> Optional[dict]:
        data = fetch_history(self.symbol, self.timeframe, self.rsi_period + 10)
        if not data or len(data) < self.rsi_period + 1:
            return None

        closes = [c["close"] for c in data]
        rsi = calc_rsi(closes, self.rsi_period)
        if rsi is None:
            return None

        signal = None
        if rsi <= self.oversold:
            signal = {
                "action": "BUY",
                "symbol": self.symbol,
                "risk_pct": self.risk_pct,
                "reason": f"RSI oversold: {rsi:.1f} <= {self.oversold}",
            }
        elif rsi >= self.overbought:
            signal = {
                "action": "SELL",
                "symbol": self.symbol,
                "risk_pct": self.risk_pct,
                "reason": f"RSI overbought: {rsi:.1f} >= {self.overbought}",
            }

        self._last_rsi = rsi
        return signal
