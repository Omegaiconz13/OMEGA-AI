"""
Strategy Backtesting Engine
Uses MT5 historical data to test trading strategies.
"""
import MetaTrader5 as mt5
import numpy as np


def fetch_history(symbol, timeframe="H1", bars=500):
    """Fetch historical bars from MT5."""
    tf_map = {
        "M1": mt5.TIMEFRAME_M1,
        "M5": mt5.TIMEFRAME_M5,
        "M15": mt5.TIMEFRAME_M15,
        "M30": mt5.TIMEFRAME_M30,
        "H1": mt5.TIMEFRAME_H1,
        "H4": mt5.TIMEFRAME_H4,
        "D1": mt5.TIMEFRAME_D1,
        "W1": mt5.TIMEFRAME_W1,
    }
    tf = tf_map.get(timeframe.upper(), mt5.TIMEFRAME_H1)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, bars)
    if rates is None or len(rates) == 0:
        return None
    
    result = []
    for r in rates:
        result.append({
            "time": str(r[0]),
            "open": r[1],
            "high": r[2],
            "low": r[3],
            "close": r[4],
            "volume": r[5]
        })
    return result


def calculate_sma(data, period):
    """Simple Moving Average."""
    closes = np.array([c["close"] for c in data])
    if len(closes) < period:
        return None
    sma = np.convolve(closes, np.ones(period)/period, mode='valid')
    return sma[-1]


def calculate_ema(data, period):
    """Exponential Moving Average."""
    closes = np.array([c["close"] for c in data])
    if len(closes) < period:
        return None
    multiplier = 2 / (period + 1)
    ema = closes[0]
    for price in closes[1:]:
        ema = (price - ema) * multiplier + ema
    return ema


def calculate_rsi(data, period=14):
    """Relative Strength Index."""
    closes = np.array([c["close"] for c in data])
    if len(closes) < period + 1:
        return None
    
    deltas = np.diff(closes)
    gains = np.where(deltas > 0, deltas, 0)
    losses = np.where(deltas < 0, -deltas, 0)
    
    avg_gain = np.mean(gains[-period:])
    avg_loss = np.mean(losses[-period:])
    
    if avg_loss == 0:
        return 100
    rs = avg_gain / avg_loss
    rsi = 100 - (100 / (1 + rs))
    return round(rsi, 2)


def calculate_macd(data, fast=12, slow=26, signal=9):
    """MACD indicator."""
    closes = np.array([c["close"] for c in data])
    if len(closes) < slow + signal:
        return None, None, None
    
    def ema_array(prices, period):
        multiplier = 2 / (period + 1)
        result = np.zeros_like(prices)
        result[0] = prices[0]
        for i in range(1, len(prices)):
            result[i] = (prices[i] - result[i-1]) * multiplier + result[i-1]
        return result
    
    ema_fast = ema_array(closes, fast)
    ema_slow = ema_array(closes, slow)
    macd_line = ema_fast - ema_slow
    signal_line = ema_array(macd_line, signal)
    histogram = macd_line - signal_line
    
    return round(macd_line[-1], 4), round(signal_line[-1], 4), round(histogram[-1], 4)


def get_indicators(symbol, timeframe="H1"):
    """Get all indicators for a symbol."""
    data = fetch_history(symbol, timeframe, 200)
    if not data:
        return {"error": f"Could not fetch data for {symbol}"}
    
    macd_val, sig_val, hist_val = calculate_macd(data)
    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "bars": len(data),
        "current_price": data[-1]["close"],
        "sma_20": round(calculate_sma(data, 20), 2) if len(data) >= 20 else None,
        "sma_50": round(calculate_sma(data, 50), 2) if len(data) >= 50 else None,
        "sma_200": round(calculate_sma(data, 200), 2) if len(data) >= 200 else None,
        "ema_20": round(calculate_ema(data, 20), 2) if len(data) >= 20 else None,
        "rsi_14": calculate_rsi(data, 14),
        "macd": macd_val,
        "signal": sig_val,
        "histogram": hist_val,
        "high_20": round(max(d["high"] for d in data[-20:]), 2),
        "low_20": round(min(d["low"] for d in data[-20:]), 2),
        "high_50": round(max(d["high"] for d in data[-50:]), 2) if len(data) >= 50 else None,
        "low_50": round(min(d["low"] for d in data[-50:]), 2) if len(data) >= 50 else None,
    }


def backtest_ma_crossover(symbol, fast_period=10, slow_period=30, bars=1000):
    """Backtest a moving average crossover strategy."""
    data = fetch_history(symbol, "H1", bars)
    if not data or len(data) < slow_period + 1:
        return {"error": "Not enough data"}
    
    closes = np.array([c["close"] for c in data])
    
    # Calculate fast and slow SMAs
    fast_sma = np.convolve(closes, np.ones(fast_period)/fast_period, mode='valid')
    slow_sma = np.convolve(closes, np.ones(slow_period)/slow_period, mode='valid')
    
    # Align arrays
    min_len = min(len(fast_sma), len(slow_sma))
    fast_sma = fast_sma[-min_len:]
    slow_sma = slow_sma[-min_len:]
    
    # Simulate trading
    position = 0  # 0 = flat, 1 = long
    trades = []
    balance = 10000
    
    for i in range(1, min_len):
        price = closes[-(min_len - i)]
        
        # Buy signal: fast crosses above slow
        if fast_sma[i-1] <= slow_sma[i-1] and fast_sma[i] > slow_sma[i] and position == 0:
            position = 1
            trades.append({"type": "BUY", "price": price, "bar": i})
        
        # Sell signal: fast crosses below slow
        elif fast_sma[i-1] >= slow_sma[i-1] and fast_sma[i] < slow_sma[i] and position == 1:
            position = 0
            entry = trades[-1]["price"]
            pnl = (price - entry) / entry * 100
            trades.append({"type": "SELL", "price": price, "pnl_pct": round(pnl, 2), "bar": i})
    
    # Close any open position
    if position == 1 and len(trades) > 0:
        entry = trades[-1]["price"]
        final_price = closes[-1]
        pnl = (final_price - entry) / entry * 100
        trades.append({"type": "CLOSE", "price": final_price, "pnl_pct": round(pnl, 2)})
    
    # Calculate performance
    winning_trades = [t for t in trades if t.get("pnl_pct", 0) > 0]
    losing_trades = [t for t in trades if t.get("pnl_pct", 0) < 0]
    
    total_pnl = sum(t.get("pnl_pct", 0) for t in trades if "pnl_pct" in t)
    
    macd_val, sig_val, hist_val = calculate_macd(data)
    return {
        "symbol": symbol,
        "strategy": f"MA Crossover ({fast_period}/{slow_period})",
        "bars_analyzed": min_len,
        "total_trades": len([t for t in trades if "pnl_pct" in t]),
        "winning_trades": len(winning_trades),
        "losing_trades": len(losing_trades),
        "win_rate": round(len(winning_trades) / max(len([t for t in trades if "pnl_pct" in t]), 1) * 100, 2),
        "total_return_pct": round(total_pnl, 2),
        "trades": trades[-20:]  # Last 20 trades
    }


def backtest_rsi_strategy(symbol, oversold=30, overbought=70, bars=1000):
    """Backtest RSI mean reversion strategy."""
    data = fetch_history(symbol, "H1", bars)
    if not data:
        return {"error": "Not enough data"}
    
    closes = np.array([c["close"] for c in data])
    trades = []
    position = 0
    
    for i in range(15, len(closes)):
        chunk = data[i-14:i+1]
        rsi = calculate_rsi(chunk)
        if rsi is None:
            continue
        
        price = closes[i]
        
        if rsi < oversold and position == 0:
            position = 1
            trades.append({"type": "BUY", "price": price, "rsi": rsi, "bar": i})
        elif rsi > overbought and position == 1:
            position = 0
            if trades and "pnl_pct" not in trades[-1]:
                entry = trades[-1]["price"]
                pnl = (price - entry) / entry * 100
                trades[-1]["exit_price"] = price
                trades[-1]["pnl_pct"] = round(pnl, 2)
    
    if position == 1 and trades:
        entry = trades[-1]["price"]
        pnl = (closes[-1] - entry) / entry * 100
        trades[-1]["exit_price"] = closes[-1]
        trades[-1]["pnl_pct"] = round(pnl, 2)
    
    complete = [t for t in trades if "pnl_pct" in t]
    wins = [t for t in complete if t["pnl_pct"] > 0]
    total_pnl = sum(t["pnl_pct"] for t in complete)
    
    macd_val, sig_val, hist_val = calculate_macd(data)
    return {
        "symbol": symbol,
        "strategy": f"RSI Mean Reversion ({oversold}/{overbought})",
        "bars_analyzed": len(closes),
        "total_trades": len(complete),
        "winning_trades": len(wins),
        "losing_trades": len(complete) - len(wins),
        "total_return_pct": round(total_pnl, 2),
        "trades": trades[-20:]  # Last 20 trades
    }
