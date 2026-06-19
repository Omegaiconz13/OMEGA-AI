"""
Strategy Engine — manages Python-based trading strategies.
"""
import asyncio
import logging
import uuid
from typing import Optional

from strategies import BUILTIN_STRATEGIES, StrategyBase
from backtest import fetch_history
from trading import place_trade

logger = logging.getLogger("strategy_engine")


class StrategyEngine:
    def __init__(self):
        self._instances: dict[str, StrategyBase] = {}
        self._tasks: dict[str, asyncio.Task] = {}
        self._loop_interval = 60

    def list_available(self) -> list[dict]:
        return [cls.metadata() for cls in BUILTIN_STRATEGIES.values()]

    def list_running(self) -> list[dict]:
        return [s.status() for s in self._instances.values()]

    def get_status(self, strategy_id: str) -> Optional[dict]:
        s = self._instances.get(strategy_id)
        return s.status() if s else None

    async def start(self, strategy_type: str, params: dict) -> dict:
        if strategy_type not in BUILTIN_STRATEGIES:
            return {"error": f"Unknown strategy type: {strategy_type}"}
        cls = BUILTIN_STRATEGIES[strategy_type]
        strategy_id = f"{strategy_type}_{uuid.uuid4().hex[:8]}"
        instance = cls(strategy_id, params)
        await instance.init()
        self._instances[strategy_id] = instance
        task = asyncio.create_task(self._run_loop(strategy_id))
        self._tasks[strategy_id] = task
        await instance.start()
        logger.info("Started strategy %s (%s) on %s", strategy_id, strategy_type, params.get("symbol"))
        return {"success": True, "strategy_id": strategy_id, "status": instance.status()}

    async def stop(self, strategy_id: str) -> dict:
        instance = self._instances.get(strategy_id)
        if not instance:
            return {"error": f"Strategy not found: {strategy_id}"}
        await instance.stop()
        task = self._tasks.pop(strategy_id, None)
        if task:
            task.cancel()
        self._instances.pop(strategy_id, None)
        logger.info("Stopped strategy %s", strategy_id)
        return {"success": True, "message": f"Strategy {strategy_id} stopped"}

    async def _run_loop(self, strategy_id: str):
        instance = self._instances.get(strategy_id)
        if not instance:
            return
        while instance.running:
            try:
                data = fetch_history(instance.symbol, instance.timeframe, 5)
                if data and len(data) > 0:
                    latest_bar = data[-1]
                    bar_time = latest_bar.get("time", 0)
                    if isinstance(bar_time, (int, float)) and bar_time != instance.last_bar_time:
                        instance.last_bar_time = bar_time
                        signal = await instance.on_bar(latest_bar)
                        if signal:
                            await self._execute_signal(strategy_id, signal)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error("Strategy %s loop error: %s", strategy_id, e, exc_info=True)
            await asyncio.sleep(self._loop_interval)

    async def _execute_signal(self, strategy_id: str, signal: dict):
        instance = self._instances.get(strategy_id)
        if not instance:
            return
        reason = signal.get("reason", "")
        logger.info("Strategy %s signal: %s", strategy_id, reason)

        if signal.get("type") == "batch":
            for s in signal.get("signals", []):
                action = s.get("action", "").upper()
                symbol = s.get("symbol", "")
                risk_pct = s.get("risk_pct", 0.5)
                if action in ("BUY", "SELL"):
                    result = place_trade(symbol, action, risk_pct=risk_pct)
                    if "error" not in result:
                        instance.trades_count += 1
            return

        action = signal.get("action", "").upper()
        symbol = signal.get("symbol", "")
        risk_pct = signal.get("risk_pct", 2.0)
        if action in ("BUY", "SELL"):
            result = place_trade(symbol, action, risk_pct=risk_pct)
            if "error" not in result:
                instance.trades_count += 1
                instance.pnl += result.get("profit", 0)


strategy_engine = StrategyEngine()
