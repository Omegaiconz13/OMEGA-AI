"""Omega AI Nova - Final Trade Test"""
import os
import sys
sys.path.insert(0, '.')
from pathlib import Path
from dotenv import load_dotenv
import MetaTrader5 as mt5
from datetime import datetime

env_path = Path(__file__).parent.parent / '.env'
if env_path.exists():
    load_dotenv(env_path)

LOGIN = int(os.getenv('LOGIN', 0))
PASSWORD = os.getenv('PASSWORD', '')
SERVER = os.getenv('SERVER', '')

if not LOGIN or not PASSWORD or not SERVER:
    print("ERROR: MT5 credentials not found. Set LOGIN, PASSWORD, and SERVER in .env")
    sys.exit(1)

print("Current time:", datetime.now())

ok = mt5.initialize(login=LOGIN, password=PASSWORD, server=SERVER)
print("MT5 init:", ok)

# Check existing positions
positions = mt5.positions_get()
print("\nOpen positions:", len(positions) if positions else 0)
if positions:
    for p in positions:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        print(f"  {p.symbol} {side} Vol:{p.volume} Entry:{p.price_open:.2f} Cur:{p.price_current:.2f} SL:{p.sl:.2f} TP:{p.tp:.2f} PnL:{p.profit:.2f}")

# Check BTCUSDm market
mt5.symbol_select('BTCUSDm', True)
tick = mt5.symbol_info_tick('BTCUSDm')
spread = round(tick.ask - tick.bid, 2)
print(f"\nBTCUSDm: Bid={tick.bid} Ask={tick.ask} Spread={spread}")

# Try a simple market BUY on BTCUSDm (since we already have a position)
req = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': 'BTCUSDm',
    'volume': 0.01,
    'type': mt5.ORDER_TYPE_BUY,
    'price': tick.ask,
    'deviation': 30,
    'magic': 234001,
    'comment': 'Nova test BUY',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}
result = mt5.order_send(req)
print(f"\nBTCUSDm BUY test: retcode={result.retcode} ({result.comment})")

# Try a simple market SELL
req2 = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': 'BTCUSDm',
    'volume': 0.01,
    'type': mt5.ORDER_TYPE_SELL,
    'price': tick.bid,
    'deviation': 30,
    'magic': 234002,
    'comment': 'Nova test SELL',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}
result2 = mt5.order_send(req2)
print(f"BTCUSDm SELL test: retcode={result2.retcode} ({result2.comment})")

# Try pending order
req3 = {
    'action': mt5.TRADE_ACTION_PENDING,
    'symbol': 'BTCUSDm',
    'volume': 0.01,
    'type': mt5.ORDER_TYPE_BUY_LIMIT,
    'price': round(tick.bid - 200, 2),
    'sl': round(tick.bid - 500, 2),
    'tp': round(tick.bid + 300, 2),
    'deviation': 30,
    'magic': 234003,
    'comment': 'Nova pending',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}
result3 = mt5.order_send(req3)
print(f"BTCUSDm PENDING test: retcode={result3.retcode} ({result3.comment})")

# Try a different symbol - XRPUSDm (was in full-mode list)
mt5.symbol_select('XRPUSDm', True)
tick_x = mt5.symbol_info_tick('XRPUSDm')
if tick_x:
    print(f"\nXRPUSDm: Bid={tick_x.bid} Ask={tick_x.ask}")
    req4 = {
        'action': mt5.TRADE_ACTION_DEAL,
        'symbol': 'XRPUSDm',
        'volume': 0.01,
        'type': mt5.ORDER_TYPE_BUY,
        'price': tick_x.ask,
        'sl': round(tick_x.ask * 0.99, 4),
        'tp': round(tick_x.ask * 1.02, 4),
        'deviation': 30,
        'magic': 234004,
        'comment': 'Nova XRP',
        'type_time': mt5.ORDER_TIME_GTC,
        'type_filling': mt5.ORDER_FILLING_IOC,
    }
    result4 = mt5.order_send(req4)
    print(f"XRPUSDm BUY: retcode={result4.retcode} ({result4.comment})")

# Final account check
acc = mt5.account_info()
print(f"\nFinal: Balance=${acc.balance:.2f} Equity=${acc.equity:.2f}")

mt5.shutdown()
print("Done")
