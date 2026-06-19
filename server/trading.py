"""
Trade execution with proper risk-based position sizing.
Risk = fixed % of account (default 2% total).
SL determines lot size, not the other way around.
"""
import MetaTrader5 as mt5
import numpy as np

# Defaults
DEFAULT_RISK_PCT = 2.0  # 2% total account risk


def calculate_atr(rates, period=14):
    """Calculate ATR from rate data."""
    if rates is None or len(rates) < period:
        return None
    high = rates['high']
    low = rates['low']
    close = rates['close']
    prev_close = np.roll(close, 1)
    prev_close[0] = close[0]
    tr = np.maximum(high - low,
                    np.maximum(np.abs(high - prev_close),
                               np.abs(low - prev_close)))
    return float(np.mean(tr[-period:]))


def get_technical_sl_tp(symbol, price):
    """Get SL and TP levels from technical analysis."""
    rates_h1 = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_H1, 0, 30)
    rates_h4 = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_H4, 0, 30)

    atr_h1 = calculate_atr(rates_h1) or 300
    atr_h4 = calculate_atr(rates_h4) or 600

    recent_low = float(np.min(rates_h1['low'][-20:])) if rates_h1 is not None else price - atr_h1
    recent_high = float(np.max(rates_h1['high'][-20:])) if rates_h1 is not None else price + atr_h1

    sl_distance = atr_h1 * 2.0
    stop_loss = max(price - sl_distance, recent_low - atr_h1 * 0.3)

    tp_distance = sl_distance * 1.5
    take_profit = min(price + tp_distance, recent_high + atr_h1 * 0.5)

    return {
        "stop_loss": round(stop_loss, 2),
        "take_profit": round(take_profit, 2),
        "sl_distance": round(price - stop_loss, 2),
        "tp_distance": round(take_profit - price, 2),
        "atr_h1": round(atr_h1, 2),
        "atr_h4": round(atr_h4, 2),
        "rr_ratio": round((take_profit - price) / (price - stop_loss), 2) if price != stop_loss else 0
    }


def calculate_lots(symbol, risk_amount, sl_distance):
    """Calculate lot size so SL hit = risk_amount."""
    info = mt5.symbol_info(symbol)
    if not info:
        return 0.0
    contract_size = info.trade_contract_size
    dollar_risk_per_lot = sl_distance * contract_size
    if dollar_risk_per_lot <= 0:
        return info.volume_min
    lots_raw = risk_amount / dollar_risk_per_lot
    lots = round(lots_raw / info.volume_step) * info.volume_step
    lots = max(lots, info.volume_min)
    lots = min(lots, info.volume_max)
    return lots


def place_trade(symbol, order_type, risk_pct=None, num_positions=1, volume=None):
    """Place a trade with proper risk-based sizing.

    Args:
        symbol: Trading symbol (e.g. "EURUSD")
        order_type: "BUY" or "SELL"
        risk_pct: Percentage of account to risk (used if volume is None)
        num_positions: Number of positions to split into
        volume: Direct lot size (overrides risk_pct calculation)
    """
    risk_pct = risk_pct or DEFAULT_RISK_PCT
    account = mt5.account_info()
    if not account:
        return {"error": "No account info"}

    tick = mt5.symbol_info_tick(symbol)
    if not tick:
        return {"error": f"Symbol {symbol} not found"}

    price = tick.ask if order_type == "BUY" else tick.bid
    levels = get_technical_sl_tp(symbol, price)
    sl_distance = levels["sl_distance"]

    if volume is not None:
        # Use caller-specified volume — risk engine has already computed it
        lots = volume
        risk_per_position = 0
        total_risk = 0
    else:
        total_risk = account.balance * (risk_pct / 100)
        risk_per_position = total_risk / num_positions
        lots = calculate_lots(symbol, risk_per_position, sl_distance)

    if lots <= 0:
        return {"error": "Could not calculate lot size"}

    mt5_type = mt5.ORDER_TYPE_BUY if order_type == "BUY" else mt5.ORDER_TYPE_SELL
    sl_price = price - sl_distance if order_type == "BUY" else price + sl_distance
    tp_price = price + levels["tp_distance"] if order_type == "BUY" else price - levels["tp_distance"]

    results = []
    for i in range(num_positions):
        request = {
            "action": mt5.TRADE_ACTION_DEAL,
            "symbol": symbol,
            "volume": lots,
            "type": mt5_type,
            "price": price,
            "sl": round(sl_price, 2),
            "tp": round(tp_price, 2),
            "deviation": 20,
            "magic": 123456,
            "comment": f"Omega AI {i+1}/{num_positions}",
            "type_time": mt5.ORDER_TIME_GTC,
            "type_filling": mt5.ORDER_FILLING_IOC,
        }
        result = mt5.order_send(request)
        if result.retcode == mt5.TRADE_RETCODE_DONE:
            results.append({
                "ticket": result.order,
                "volume": result.volume,
                "price": result.price,
                "sl": round(sl_price, 2),
                "tp": round(tp_price, 2),
                "status": "filled"
            })
        else:
            results.append({
                "error": f"Order {i+1} failed: {result.comment}",
                "status": "failed"
            })

    return {
        "symbol": symbol,
        "type": order_type,
        "lot_size": lots,
        "entry_price": price,
        "stop_loss": round(sl_price, 2),
        "take_profit": round(tp_price, 2),
        "risk_per_position": round(risk_per_position, 2),
        "total_risk": round(total_risk, 2),
        "risk_pct": risk_pct,
        "rr_ratio": levels["rr_ratio"],
        "results": results
    }


def close_position(ticket):
    """Close a position by ticket number."""
    pos = mt5.positions_get(ticket=ticket)
    if not pos:
        return {"error": f"Position #{ticket} not found"}
    pos = pos[0]
    tick = mt5.symbol_info_tick(pos.symbol)
    close_type = mt5.ORDER_TYPE_SELL if pos.type == mt5.ORDER_TYPE_BUY else mt5.ORDER_TYPE_BUY
    close_price = tick.bid if pos.type == mt5.ORDER_TYPE_BUY else tick.ask

    request = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": pos.symbol,
        "volume": pos.volume,
        "type": close_type,
        "position": ticket,
        "price": close_price,
        "deviation": 20,
        "magic": 123456,
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    result = mt5.order_send(request)
    if result.retcode == mt5.TRADE_RETCODE_DONE:
        return {
            "ticket": ticket,
            "profit": pos.profit,
            "status": "closed"
        }
    return {"error": f"Close failed: {result.comment}"}


def update_sltp(ticket, sl=None, tp=None):
    """Update SL/TP for a position."""
    pos = mt5.positions_get(ticket=ticket)
    if not pos:
        return {"error": f"Position #{ticket} not found"}
    pos = pos[0]

    request = {
        "action": mt5.TRADE_ACTION_SLTP,
        "position": ticket,
        "symbol": pos.symbol,
        "volume": pos.volume,
        "sl": sl if sl is not None else pos.sl,
        "tp": tp if tp is not None else pos.tp,
        "deviation": 20,
        "magic": 123456,
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    result = mt5.order_send(request)
    if result.retcode == mt5.TRADE_RETCODE_DONE:
        return {"ticket": ticket, "sl": sl, "tp": tp, "status": "updated"}
    return {"error": f"Update failed: {result.comment}"}


def apply_trailing_stop(symbol, atr_period=14, atr_multiplier=2.0):
    """Apply ATR-based trailing stop to all positions for a symbol."""
    rates = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_H1, 0, max(30, atr_period + 5))
    atr = calculate_atr(rates, atr_period)
    if not atr:
        return {"error": "Could not calculate ATR"}

    tick = mt5.symbol_info_tick(symbol)
    positions = mt5.positions_get(symbol=symbol) or []
    results = []

    for pos in positions:
        if pos.type == mt5.ORDER_TYPE_BUY:
            new_sl = tick.bid - (atr * atr_multiplier)
            if pos.sl == 0 or new_sl > pos.sl:
                res = update_sltp(pos.ticket, sl=round(new_sl, 2))
                results.append({**res, "direction": "BUY"})
        elif pos.type == mt5.ORDER_TYPE_SELL:
            new_sl = tick.ask + (atr * atr_multiplier)
            if pos.sl == 0 or new_sl < pos.sl:
                res = update_sltp(pos.ticket, sl=round(new_sl, 2))
                results.append({**res, "direction": "SELL"})

    return {
        "symbol": symbol,
        "atr": round(atr, 2),
        "trail_distance": round(atr * atr_multiplier, 2),
        "positions_checked": len(positions),
        "results": results
    }


def get_positions(symbol=None):
    """Get all open positions."""
    positions = mt5.positions_get(symbol=symbol) if symbol else mt5.positions_get()
    if positions is None or len(positions) == 0:
        return []
    result = []
    for pos in positions:
        result.append({
            "ticket": pos.ticket,
            "symbol": pos.symbol,
            "type": "BUY" if pos.type == mt5.ORDER_TYPE_BUY else "SELL",
            "volume": pos.volume,
            "open_price": pos.price_open,
            "current_price": pos.price_current,
            "sl": pos.sl,
            "tp": pos.tp,
            "profit": pos.profit,
            "swap": pos.swap,
            "commission": pos.commission,
            "magic": pos.magic,
            "comment": pos.comment,
        })
    return result
