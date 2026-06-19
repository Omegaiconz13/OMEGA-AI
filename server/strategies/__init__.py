from strategies.base import StrategyBase
from strategies.ma_crossover import MaCrossover
from strategies.rsi_strategy import RsiStrategy
from strategies.macd_strategy import MacdStrategy
from strategies.grid_strategy import GridStrategy

BUILTIN_STRATEGIES = {
    "ma_crossover": MaCrossover,
    "rsi": RsiStrategy,
    "macd": MacdStrategy,
    "grid": GridStrategy,
}
