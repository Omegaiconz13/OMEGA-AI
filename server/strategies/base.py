import logging
from typing import Optional

logger = logging.getLogger("strategy_base")


class StrategyBase:
    name = ""
    description = ""
    default_params: dict = {}

    def __init__(self, strategy_id: str, params: dict):
        self.id = strategy_id
        self.symbol = params.get("symbol", "BTCUSDm")
        self.timeframe = params.get("timeframe", "H1")
        self.params = {**self.default_params, **params}
        self.running = False
        self.last_bar_time = 0
        self.trades_count = 0
        self.pnl = 0.0

    async def init(self):
        pass

    async def on_bar(self, bar: dict) -> Optional[dict]:
        raise NotImplementedError

    async def start(self):
        self.running = True
        logger.info("Strategy %s started on %s %s", self.name, self.symbol, self.timeframe)

    async def stop(self):
        self.running = False
        logger.info("Strategy %s stopped", self.id)

    def status(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "symbol": self.symbol,
            "timeframe": self.timeframe,
            "running": self.running,
            "trades_count": self.trades_count,
            "pnl": round(self.pnl, 2),
            "params": {k: v for k, v in self.params.items() if k not in ("symbol", "timeframe")},
        }

    @classmethod
    def metadata(cls) -> dict:
        return {
            "type": cls.__name__,
            "name": cls.name,
            "description": cls.description,
            "default_params": cls.default_params,
        }
