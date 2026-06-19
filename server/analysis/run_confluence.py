"""ASCII-only Confluence Analysis Runner - runs in any terminal"""
import sys, json
sys.path.insert(0, '.')

import MetaTrader5 as mt5
import pandas as pd
import numpy as np

mt5.initialize()
from smc_analysis import run_smc_analysis, HAS_SMC
from analysis import wyckoff, support_resistance, harmonic_patterns, elliott_wave, volume_profile
from smc_analysis import fetch_ohlc_data

symbols = ["BTCUSDm", "ETHUSDm"]

for symbol in symbols:
    mt5.symbol_select(symbol, True)
    tick = mt5.symbol_info_tick(symbol)

    print("=" * 60)
    print(f"  OMEGA AI - CONFLUENCE ANALYSIS: {symbol}")
    print("=" * 60)

    if tick:
        print(f"  Price: Bid={tick.bid} Ask={tick.ask} Spread={round(tick.ask-tick.bid, 5)}")

    # 1. SMC Analysis
    print("\n  1. SMC (Smart Money Concepts)")
    smc = run_smc_analysis(symbol, "H1", 200)
    if "error" not in smc:
        print(f"     Structure: {smc['market_structure']}")
        print(f"     Price: {smc['current_price']}")
        print(f"     FVGs: {smc['fair_value_gaps']['count']}")
        print(f"     Order Blocks: {smc['order_blocks']['count']}")
        print(f"     Liquidity Sweeps: {smc['liquidity']['swept_count']}")
        print(f"     Swing High: {smc['swing_levels']['current_swing_high']}")
        print(f"     Swing Low: {smc['swing_levels']['current_swing_low']}")
        if smc['liquidity']['unswept_levels']:
            for liq in smc['liquidity']['unswept_levels']:
                print(f"     UNSWEPT: {liq['type']} at {liq['level']}")
    else:
        print(f"     SMC Error: {smc['error']}")

    # Fetch data
    ohlc = fetch_ohlc_data(symbol, "H1", 300)
    if ohlc is None or len(ohlc) < 60:
        print(f"  ERROR: Not enough data")
        continue

    # 2. Wyckoff
    print("\n  2. Wyckoff Method")
    w = wyckoff.analyze_phases(ohlc)
    if "error" not in w:
        print(f"     Phase: {w['phase']}")
        print(f"     Bias: {w['bias']}")
        print(f"     Springs: {w['signals']['springs_detected']}")
        print(f"     Upthrusts: {w['signals']['upthrusts_detected']}")
        print(f"     Acc Signal: {w['signals']['accumulation_signals']}")
        print(f"     Dist Signal: {w['signals']['distribution_signals']}")
    else:
        print(f"     Wyckoff Error: {w['error']}")

    # 3. S/R Levels
    print("\n  3. Support & Resistance")
    sr = support_resistance.find_levels(ohlc)
    if "error" not in sr:
        print(f"     Nearest Support: {sr['nearest_support']}")
        print(f"     Nearest Resistance: {sr['nearest_resistance']}")
        for s in sr['levels']['support']:
            print(f"     Support: {s['level']} ({s['source']})")
        for r in sr['levels']['resistance']:
            print(f"     Resistance: {r['level']} ({r['source']})")
        if sr['trendlines']:
            for t in sr['trendlines']:
                print(f"     Trendline: {t['type']} at {t['current_value']}")
    else:
        print(f"     S/R Error: {sr['error']}")

    # 4. Volume Profile
    print("\n  4. Volume Profile")
    vp = volume_profile.analyze(ohlc)
    if "error" not in vp:
        print(f"     POC: {vp['point_of_control']}")
        print(f"     VAH: {vp['value_area_high']}")
        print(f"     VAL: {vp['value_area_low']}")
        print(f"     Position: {vp['price_position']}")
        if vp.get('high_volume_nodes'):
            for n in vp['high_volume_nodes'][:3]:
                print(f"     HVN: {n['price']} (x{n['relative_volume']:.1f})")
    else:
        print(f"     VP Error: {vp['error']}")

    # 5. Harmonic Patterns
    print("\n  5. Harmonic Patterns")
    hp = harmonic_patterns.find_patterns(ohlc)
    if "error" not in hp:
        print(f"     Found: {hp['total_found']}")
        for p in hp['patterns'][:3]:
            print(f"     {p['pattern']} {p['direction']} Entry:{p['entry_zone']} SL:{p['stop_loss']} Status:{p['status']}")
    else:
        print(f"     HP Error: {hp['error']}")

    # 6. Elliott Wave
    print("\n  6. Elliott Wave")
    ew = elliott_wave.count_waves(ohlc)
    if "error" not in ew:
        print(f"     Impulses: {ew['total_impulses']}")
        if ew['waves']:
            for wv in ew['waves'][:2]:
                print(f"     {wv['type']} D:{wv['direction']} S:{wv['status']}")
                print(f"       W4:{wv['price_levels']['wave_4']} W5:{wv['price_levels']['wave_5_target']}")
        print(f"     {ew['message']}")
    else:
        print(f"     EW Error: {ew['error']}")

    # CONFLUENCE SCORING
    print("\n" + "=" * 60)
    print("  CONFLUENCE SCORING ENGINE")
    print("=" * 60)

    votes = {"BUY": 0.0, "SELL": 0.0, "NEUTRAL": 0.0}

    def add_vote(source, vote, strength, reason):
        votes[vote] += strength
        print(f"  {source:20s} -> {vote:8s} (str={strength:.2f})  {reason}")

    # SMC
    if "error" not in smc:
        ms = smc['market_structure']
        if 'BULLISH' in ms:
            add_vote("SMC", "BUY", 1.0, ms)
        elif 'BEARISH' in ms:
            add_vote("SMC", "SELL", 1.0, ms)
        else:
            add_vote("SMC", "NEUTRAL", 0.5, "Ranging")

    # Wyckoff
    if "error" not in w:
        if 'BULLISH' in w['bias']:
            acc = w['signals']['accumulation_signals']
            s = 0.5 + 0.3 * min(acc/3, 1) + (0.2 if w['signals']['springs_detected'] > 0 else 0)
            add_vote("Wyckoff", "BUY", min(s, 1.0), w['phase'])
        elif 'BEARISH' in w['bias']:
            dist = w['signals']['distribution_signals']
            s = 0.5 + 0.3 * min(dist/3, 1) + (0.2 if w['signals']['upthrusts_detected'] > 0 else 0)
            add_vote("Wyckoff", "SELL", min(s, 1.0), w['phase'])
        else:
            add_vote("Wyckoff", "NEUTRAL", 0.3, "Indeterminate")

    # S/R
    if "error" not in sr and tick:
        p = tick.bid
        ns = sr.get('nearest_support', 0)
        nr = sr.get('nearest_resistance', 0)
        if ns and nr and p:
            d2s = p - ns
            d2r = nr - p
            total = d2s + d2r
            if total > 0:
                ratio = d2r / total
                if ratio > 0.6:
                    s = min((ratio - 0.5) * 4, 1.0)
                    add_vote("S/R", "BUY", s, f"Near support {ns}")
                elif ratio < 0.4:
                    s = min((0.5 - ratio) * 4, 1.0)
                    add_vote("S/R", "SELL", s, f"Near resistance {nr}")
                else:
                    add_vote("S/R", "NEUTRAL", 0.4, "Mid-range")

    # Volume Profile
    if "error" not in vp:
        pos = vp.get('price_position', '')
        if pos == 'below_value':
            add_vote("VolProf", "BUY", 0.7, "Discount zone")
        elif pos == 'above_value':
            add_vote("VolProf", "SELL", 0.7, "Premium zone")
        else:
            add_vote("VolProf", "NEUTRAL", 0.3, "Fair value")

    # Harmonic
    if "error" not in hp and hp['total_found'] > 0:
        for p in hp['patterns'][:2]:
            s = 0.6 if p.get('status') == 'active' else 0.3
            v = 'BUY' if p['direction'] == 'BULLISH' else 'SELL'
            add_vote("Harmonic", v, s, f"{p['pattern']} at {p['entry_zone']}")

    # Elliott Wave
    if "error" not in ew:
        for wv in ew['waves'][:1]:
            if wv['status'] == 'forming':
                v = 'BUY' if 'bullish' in wv['type'] else 'SELL'
                add_vote("Elliott", v, 0.5, f"W5 target: {wv['price_levels']['wave_5_target']}")
            else:
                add_vote("Elliott", "NEUTRAL", 0.2, "Completed/no count")

    # FINAL
    total = votes['BUY'] + votes['SELL'] + votes['NEUTRAL']
    if total > 0:
        buy_pct = votes['BUY'] / total * 100
        sell_pct = votes['SELL'] / total * 100

        print(f"\n  FINAL: BUY={votes['BUY']:.1f} SELL={votes['SELL']:.1f} NEUTRAL={votes['NEUTRAL']:.1f}")
        print(f"  Buy Confidence: {buy_pct:.0f}%")
        print(f"  Sell Confidence: {sell_pct:.0f}%")

        signal = abs(buy_pct - sell_pct)
        direction = "BUY" if buy_pct > sell_pct else "SELL"

        if signal < 15:
            print(f"  DECISION: NEUTRAL - Conviction too low ({signal:.0f}%)")
            print(f"  No trade recommended.")
        elif direction == "BUY" and buy_pct > 55:
            print(f"  DECISION: BULLISH BUY ({buy_pct:.0f}% conf, {signal:.0f}% conv)")
        elif direction == "SELL" and sell_pct > 55:
            print(f"  DECISION: BEARISH SELL ({sell_pct:.0f}% conf, {signal:.0f}% conv)")
        else:
            print(f"  DECISION: NEUTRAL")

        print("=" * 60)

mt5.shutdown()
