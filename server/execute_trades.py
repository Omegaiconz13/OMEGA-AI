"""Omega AI Nova - Execute Best Available Trades"""
import os
import sys
sys.path.insert(0, '.')
from pathlib import Path
from dotenv import load_dotenv
import MetaTrader5 as mt5
import pandas as pd

env_path = Path(__file__).parent.parent / '.env'
if env_path.exists():
    load_dotenv(env_path)

LOGIN = int(os.getenv('LOGIN', 0))
PASSWORD = os.getenv('PASSWORD', '')
SERVER = os.getenv('SERVER', '')

if not LOGIN or not PASSWORD or not SERVER:
    print("ERROR: MT5 credentials not found. Set LOGIN, PASSWORD, and SERVER in .env")
    sys.exit(1)

mt5.initialize(login=LOGIN, password=PASSWORD, server=SERVER)

# --- Check BTCUSDm position ---
print("=== BTCUSDm POSITION ===")
btc_pos = mt5.positions_get(symbol='BTCUSDm')
if btc_pos:
    for p in btc_pos:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        tick = mt5.symbol_info_tick('BTCUSDm')
        print(f"  BTCUSDm {side} Vol:{p.volume} Entry:{p.price_open:.2f} Curr:{p.price_current:.2f} SL:{p.sl:.2f} TP:{p.tp:.2f} PnL:{p.profit:.2f}")

        # Check if SL should be tightened as price moved
        dist_to_sl = (p.price_current - p.sl) if p.sl > 0 else 0
        print(f"  Distance to SL: {dist_to_sl:.2f}")
        if dist_to_sl < 200:
            print(f"  SL ADJUSTMENT NOT NEEDED - SL within safe range")
        else:
            print(f"  SL COULD BE TIGHTENED - not doing it now, letting trade breathe")

        # Check if we should trail SL
        if p.profit > 0:
            print(f"  POSITION IN PROFIT - consider trailing SL")
        else:
            print(f"  POSITION IN DRAWDOWN - maintaining original SL at support")
else:
    print("  BTCUSDm position closed - no longer open")

# --- TRADE 1: LINKUSDm SELL (RR 2.04, most favourable) ---
symbol = 'LINKUSDm'
print(f"\n=== TRYING {symbol} SELL ===")
mt5.symbol_select(symbol, True)
tick = mt5.symbol_info_tick(symbol)
info = mt5.symbol_info(symbol)

lot = 0.01
entry = tick.bid  # SELL at bid

# ATR-based SL/TP
rates = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_H1, 0, 50)
if rates is not None and len(rates) > 14:
    df = pd.DataFrame(rates)
    tr = df['high'] - df['low']
    atr = tr.tail(14).mean()

    sl = round(entry + 1.5 * atr, 2)
    tp = round(entry - 2.0 * atr, 2)
    risk_per_unit = sl - entry
    reward_per_unit = entry - tp
    rr = reward_per_unit / risk_per_unit if risk_per_unit > 0 else 0
    risk_dollars = risk_per_unit * lot * info.trade_contract_size if info else 0
else:
    sl = round(entry * 1.01, 4)
    tp = round(entry * 0.99, 4)
    risk_per_unit = sl - entry
    reward_per_unit = entry - tp
    rr = reward_per_unit / risk_per_unit if risk_per_unit > 0 else 0
    risk_dollars = 0

print(f"  Entry: {entry:.4f}")
print(f"  SL: {sl:.4f}")
print(f"  TP: {tp:.4f}")
print(f"  RR: {rr:.2f}")
print(f"  Risk: ${risk_dollars:.2f}")

request = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': symbol,
    'volume': lot,
    'type': mt5.ORDER_TYPE_SELL,
    'price': entry,
    'sl': sl,
    'tp': tp,
    'deviation': 20,
    'magic': 234000,
    'comment': 'Omega AI Nova',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}

result = mt5.order_send(request)
if result.retcode == mt5.TRADE_RETCODE_DONE:
    print(f"  TRADE EXECUTED! Ticket: {result.order}")
else:
    print(f"  TRADE FAILED! Retcode: {result.retcode}")
    print(f"  Comment: {result.comment}")

# --- ALL OPEN POSITIONS ---
print("\n=== ALL OPEN POSITIONS ===")
positions = mt5.positions_get()
if positions:
    for p in positions:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        print(f"  {p.symbol:10s} {side:4s} Vol:{p.volume:.2f} Entry:{p.price_open:.2f} Curr:{p.price_current:.2f} SL:{p.sl:.2f} TP:{p.tp:.2f} PnL:{p.profit:.2f}")
else:
    print("  No positions")

# --- ACCOUNT ---
acc = mt5.account_info()
print(f"\n=== ACCOUNT ===")
print(f"Balance: ${acc.balance:.2f}")
print(f"Equity: ${acc.equity:.2f}")
print(f"Margin Free: ${acc.margin_free:.2f}")

mt5.shutdown()
print("\nDone")
