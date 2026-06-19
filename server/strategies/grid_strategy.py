import logging
from typing import Optional
from strategies.base import StrategyBase

logger = logging.getLogger("strategy_grid")


class GridStrategy(StrategyBase):
    name = "Grid Trading"
    description = "Place buy/sell orders at regular intervals around the current price"
    default_params = {
        "grid_levels": 3,
        "grid_spacing_pct": 0.5,
        "risk_pct": 1.0,
    }

    def __init__(self, strategy_id: str, params: dict):
        super().__init__(strategy_id, params)
        self.grid_levels = self.params.get("grid_levels", 3)
        self.grid_spacing_pct = self.params.get("grid_spacing_pct", 0.5)
        self.risk_pct = self.params.get("risk_pct", 1.0)
        self._initialized = False

    async def on_bar(self, bar: dict) -> Optional[dict]:
        if not self._initialized:
            self._initialized = True
            price = bar.get("close", 0)
            if price == 0:
                return None
            spacing = price * self.grid_spacing_pct / 100
            signals = []
            for i in range(1, self.grid_levels + 1):
                signals.append({
                    "action": "BUY",
                    "symbol": self.symbol,
                    "risk_pct": self.risk_pct / self.grid_levels,
                    "reason": f"Grid buy level {i} at {round(price - spacing * i, 2)}",
                })
                signals.append({
                    "action": "SELL",
                    "symbol": self.symbol,
                    "risk_pct": self.risk_pct / self.grid_levels,
                    "reason": f"Grid sell level {i} at {round(price + spacing * i, 2)}",
                })
            return {"type": "batch", "signals": signals}
        return None
