"""Omega AI Nova - Debug Trading Capability"""
import os
import sys
sys.path.insert(0, '.')
from pathlib import Path
from dotenv import load_dotenv
import MetaTrader5 as mt5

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

# Step 1: Check positions
print("=== STEP 1: GET POSITIONS ===")
all_pos = mt5.positions_get()
print("Total positions:", len(all_pos) if all_pos else 0)

if all_pos and len(all_pos) > 0:
    for p in all_pos:
        side = 'BUY' if p.type == mt5.ORDER_TYPE_BUY else 'SELL'
        print(f"  {p.symbol} {side} Vol:{p.volume} Entry:{p.price_open:.2f} Cur:{p.price_current:.2f} SL:{p.sl:.2f} TP:{p.tp:.2f} PnL:{p.profit:.2f}")

    # Step 2: Try to modify SL/TP on first position
    p = all_pos[0]
    tick = mt5.symbol_info_tick(p.symbol)
    if tick and p.symbol == 'BTCUSDm':
        # Current SL is 63495.14 - let's tighten it slightly
        new_sl = round(63500, 2)
        print(f"\n=== STEP 2: MODIFY SL/TP ===")
        print(f"Symbol: {p.symbol}, Ticket: {p.ticket}")
        print(f"Current SL: {p.sl:.2f}, Current TP: {p.tp:.2f}")
        print(f"Current Bid: {tick.bid:.2f}")
        print(f"Attempting new SL: {new_sl}")

        sl_request = {
            'action': mt5.TRADE_ACTION_SLTP,
            'position': p.ticket,
            'symbol': p.symbol,
            'sl': new_sl,
            'tp': p.tp,
            'magic': p.magic,
        }
        result = mt5.order_send(sl_request)
        print(f"SL modify retcode: {result.retcode} ({result.comment})")
        if result.retcode == mt5.TRADE_RETCODE_DONE:
            print("SL UPDATED SUCCESSFULLY!")
        else:
            print("SL modify failed - reverting to original SL management")
else:
    print("No positions found")

# Step 3: Try a minimal test trade on a simple symbol
print(f"\n=== STEP 3: TEST TRADE BTCUSDm ===")
mt5.symbol_select('BTCUSDm', True)
tick_b = mt5.symbol_info_tick('BTCUSDm')
print(f"BTCUSDm Bid: {tick_b.bid}, Ask: {tick_b.ask}")

test_req = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': 'BTCUSDm',
    'volume': 0.01,
    'type': mt5.ORDER_TYPE_SELL,
    'price': tick_b.bid,
    'deviation': 20,
    'magic': 234000,
    'comment': 'Nova test',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}
test_result = mt5.order_send(test_req)
print(f"Test order retcode: {test_result.retcode}")
print(f"  Comment: {test_result.comment}")

# Step 4: Try BUY on LINKUSDm 
print(f"\n=== STEP 4: TEST BUY LINKUSDm ===")
mt5.symbol_select('LINKUSDm', True)
tick_l = mt5.symbol_info_tick('LINKUSDm')
buy_req = {
    'action': mt5.TRADE_ACTION_DEAL,
    'symbol': 'LINKUSDm',
    'volume': 0.01,
    'type': mt5.ORDER_TYPE_BUY,
    'price': tick_l.ask,
    'sl': round(tick_l.ask - 0.15, 2),
    'tp': round(tick_l.ask + 0.25, 2),
    'deviation': 20,
    'magic': 234000,
    'comment': 'Nova test',
    'type_time': mt5.ORDER_TIME_GTC,
    'type_filling': mt5.ORDER_FILLING_IOC,
}
buy_result = mt5.order_send(buy_req)
print(f"BUY test retcode: {buy_result.retcode}")
print(f"  Comment: {buy_result.comment}")

# Final account state
acc = mt5.account_info()
print(f"\n=== FINAL ACCOUNT ===")
print(f"Balance: ${acc.balance:.2f}")
print(f"Equity: ${acc.equity:.2f}")
print(f"Open positions: {len(mt5.positions_get()) if mt5.positions_get() else 0}")

mt5.shutdown()
print("\nDone")
