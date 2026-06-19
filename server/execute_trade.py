"""Omega AI Nova - Trade Execution Script"""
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

# Connect
mt5.initialize(login=LOGIN, password=PASSWORD, server=SERVER)

# --- TRADE 1: SOLUSDm BUY (89.5% confluence confidence) ---
symbol = 'SOLUSDm'
mt5.symbol_select(symbol, True)
tick = mt5.symbol_info_tick(symbol)

lot = 0.01
entry = tick.ask

# Calculate ATR for SL/TP
rates = mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_H1, 0, 50)
df = pd.DataFrame(rates)
tr = df['high'] - df['low']
atr = tr.tail(14).mean()

sl = round(entry - 1.5 * atr, 2)
tp = round(entry + 2 * atr, 2)
risk_per_unit = entry - sl
reward_per_unit = tp - entry
rr = reward_per_unit / risk_per_unit
risk_dollars = risk_per_unit * 1000 * lot

print("=== EXECUTING SOLUSDm BUY ===")
print("Volume:", lot)
print("Entry:", round(entry, 2))
print("SL:", sl)
print("TP:", tp)
print("RR:", round(rr, 2))
print("Risk: $%.2f (%.2f%% of account)" % (risk_dollars, risk_dollars/474.51*100))

# Send order
request = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': symbol,
    'volume': lot,
    'type': mt5.ORDER_TYPE_BUY,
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
    print("TRADE EXECUTED! Ticket:", result.order)
    print("Filled at:", result.price)
else:
    print("TRADE FAILED! Retcode:", result.retcode)
    print("Comment:", result.comment)

# --- Check current BTCUSDm position ---
print()
print("=== BTCUSDm POSITION CHECK ===")
btc_positions = mt5.positions_get(symbol='BTCUSDm')
if btc_positions:
    for p in btc_positions:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        tick_btc = mt5.symbol_info_tick('BTCUSDm')
        print("%s %s Vol:%s Entry:%s" % (p.symbol, side, p.volume, p.price_open))
        print("  Current:", tick_btc.bid if tick_btc else 'N/A')
        print("  SL:", p.sl, "TP:", p.tp)
        print("  Profit: %.2f" % p.profit)
        print("  Status: SL at support -- HOLD")

# --- ALL OPEN POSITIONS ---
print()
print("=== ALL OPEN POSITIONS ===")
positions = mt5.positions_get()
total_profit = 0.0
if positions:
    for p in positions:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        total_profit += p.profit
        print("  %s %s Vol:%s Entry:%.2f Curr:%.2f SL:%.2f TP:%.2f PnL:%.2f" % (
            p.symbol, side, p.volume, p.price_open, p.price_current, p.sl, p.tp, p.profit))
else:
    print("  No positions")

# --- ACCOUNT SUMMARY ---
acc = mt5.account_info()
print()
print("=== ACCOUNT SUMMARY ===")
print("Balance: $%.2f" % acc.balance)
print("Equity: $%.2f" % acc.equity)
print("Margin Free: $%.2f" % acc.margin_free)
print("Margin Level: %.2f%%" % acc.margin_level)
print("Total Floating PnL: $%.2f" % total_profit)

mt5.shutdown()
print("Done")
