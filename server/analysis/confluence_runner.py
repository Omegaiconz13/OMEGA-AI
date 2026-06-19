"""Confluence Analysis Runner
Cross-references SMC + Wyckoff + S/R + Volume Profile + Harmonic + Elliott Wave
into a weighted consensus score and trade recommendation.
"""
import sys
import json
sys.path.insert(0, '.')

import MetaTrader5 as mt5
import pandas as pd
import numpy as np

from smc_analysis import fetch_ohlc_data, run_smc_analysis, HAS_SMC
from analysis import wyckoff, support_resistance, harmonic_patterns, elliott_wave, volume_profile


def analyze_symbol(symbol: str) -> dict:
    """Run full confluence analysis on a symbol."""
    mt5.initialize()
    mt5.symbol_select(symbol, True)
    tick = mt5.symbol_info_tick(symbol)

    results = {"symbol": symbol, "timestamp": str(pd.Timestamp.now())}

    # 1. SMC Analysis        print(f"\n  {'='*60}")
    print(f"  OMEGA AI - CONFLUENCE ANALYSIS FOR {symbol}")
    print(f"{'='*60}")
    if tick:
        print(f"\n  Current Price: Bid={tick.bid} Ask={tick.ask}")
        print(f"  Spread: {round(tick.ask - tick.bid, 5)}")

    smc = run_smc_analysis(symbol, "H1", 200)
    if "error" not in smc:
        print(f"     Market Structure: {smc['market_structure']}")
        print(f"     Current Price: {smc['current_price']}")
        print(f"     FVGs: {smc['fair_value_gaps']['count']}")
        print(f"     Order Blocks: {smc['order_blocks']['count']}")
        print(f"     Liquidity Sweeps: {smc['liquidity']['swept_count']}")
        print(f"     Swing High: {smc['swing_levels']['current_swing_high']}")
        print(f"     Swing Low: {smc['swing_levels']['current_swing_low']}")
        if smc['liquidity']['unswept_levels']:
            for liq in smc['liquidity']['unswept_levels']:
                print(f"     UNSWEPT liquidity: {liq['type']} at {liq['level']}")
    else:
        print(f"     ERROR: {smc['error']}")

    # 2. Fetch OHLC for other analyses
    ohlc = fetch_ohlc_data(symbol, "H1", 300)
    if ohlc is None or len(ohlc) < 60:
        print(f"\n  ERROR: Not enough data for {symbol}")
        return {"error": f"Not enough data for {symbol}"}

    # 3. Wyckoff Analysis
    print(f"\n  {'-'*40}")
    print("  2. Wyckoff Method")
    print(f"  {'-'*40}")

    w = wyckoff.analyze_phases(ohlc)
    if "error" not in w:
        print(f"     Phase: {w['phase']}")
        print(f"     Bias: {w['bias']}")
        print(f"     Springs: {w['signals']['springs_detected']}")
        print(f"     Upthrusts: {w['signals']['upthrusts_detected']}")
        print(f"     Accumulation Signal: {w['signals']['accumulation_signals']}")
        print(f"     Distribution Signal: {w['signals']['distribution_signals']}")
        print(f"     Sign of Strength: {w['signals']['sign_of_strength']}")
        print(f"     Sign of Weakness: {w['signals']['sign_of_weakness']}")
    else:
        print(f"     ERROR: {w['error']}")

    # 4. S/R Levels
    print(f"\n  {'-'*40}")
    print("  3. Support & Resistance")
    print(f"  {'-'*40}")

    sr = support_resistance.find_levels(ohlc)
    if "error" not in sr:
        print(f"     Current Price: {sr['current_price']}")
        print(f"     Nearest Support: {sr['nearest_support']}")
        print(f"     Nearest Resistance: {sr['nearest_resistance']}")
        for s in sr['levels']['support']:
            print(f"     Support: {s['level']} ({s['source']}, {s['strength']})")
        for r in sr['levels']['resistance']:
            print(f"     Resistance: {r['level']} ({r['source']}, {r['strength']})")
        if sr['trendlines']:
            for t in sr['trendlines']:
                print(f"     Trendline: {t['type']} at {t['current_value']}")
        print(f"     Pivot: PP={sr['pivot']['pp']} R1={sr['pivot']['r1']} S1={sr['pivot']['s1']}")
    else:
        print(f"     ERROR: {sr['error']}")

    # 5. Volume Profile
    print(f"\n  {'-'*40}")
    print("  4. Volume Profile")
    print(f"  {'-'*40}")

    vp = volume_profile.analyze(ohlc)
    if "error" not in vp:
        print(f"     POC: {vp['point_of_control']}")
        print(f"     Value Area High: {vp['value_area_high']}")
        print(f"     Value Area Low: {vp['value_area_low']}")
        print(f"     Price Position: {vp['price_position']}")
        if vp.get('high_volume_nodes'):
            for n in vp['high_volume_nodes'][:3]:
                print(f"     High Vol Node: {n['price']} (x{n['relative_volume']:.1f})")
    else:
        print(f"     ERROR: {vp['error']}")

    # 6. Harmonic Patterns
    print(f"\n  {'-'*40}")
    print("  5. Harmonic Patterns")
    print(f"  {'-'*40}")

    hp = harmonic_patterns.find_patterns(ohlc)
    if "error" not in hp:
        print(f"     Total Found: {hp['total_found']}")
        for p in hp['patterns'][:3]:
            print(f"     {p['pattern']} {p['direction']} Entry:{p['entry_zone']} SL:{p['stop_loss']} Status:{p['status']}")
    else:
        print(f"     ERROR: {hp['error']}")

    # 7. Elliott Wave
    print(f"\n  {'-'*40}")
    print("  6. Elliott Wave")
    print(f"  {'-'*40}")

    ew = elliott_wave.count_waves(ohlc)
    if "error" not in ew:
        print(f"     Total Impulses: {ew['total_impulses']}")
        if ew['waves']:
            for wv in ew['waves'][:2]:
                print(f"     {wv['type']} Direction:{wv['direction']} Status:{wv['status']}")
                print(f"       W1:{wv['price_levels']['wave_1']} W2:{wv['price_levels']['wave_2']}")
                print(f"       W3:{wv['price_levels']['wave_3']} W4:{wv['price_levels']['wave_4']}")
                print(f"       W5 target:{wv['price_levels']['wave_5_target']}")
        print(f"     {ew['message']}")
    else:
        print(f"     ERROR: {ew['error']}")

    # ════════════════════════════════════════════════
    # CONFLUENCE SCORING ENGINE
    # ════════════════════════════════════════════════
        print(f"\n  {'='*60}")
    print("  CONFLUENCE SCORING ENGINE")
    print(f"{'='*60}")

    votes = {"BUY": 0.0, "SELL": 0.0, "NEUTRAL": 0.0}
    details = []

    def add_vote(source, vote, strength, reason):
        votes[vote] += strength
        details.append({"source": source, "vote": vote, "strength": strength, "reason": reason})
        print(f"  {source:25s} → {vote:8s} (strength {strength:.2f}) — {reason}")

    # SMC Vote
    if "error" not in smc:
        ms = smc['market_structure']
        if 'BULLISH' in ms:
            # Check for unswept buy-side liquidity (targets)
            has_buy_targets = any(liq['type'] == 'high' for liq in smc['liquidity']['unswept_levels'])
            strength = 1.0 + (0.2 if has_buy_targets else 0)
            add_vote("SMC", "BUY", min(strength, 1.2), ms)
        elif 'BEARISH' in ms:
            has_sell_targets = any(liq['type'] == 'low' for liq in smc['liquidity']['unswept_levels'])
            strength = 1.0 + (0.2 if has_sell_targets else 0)
            add_vote("SMC", "SELL", min(strength, 1.2), ms)
        else:
            add_vote("SMC", "NEUTRAL", 0.5, "Ranging market")

    # Wyckoff Vote
    if "error" not in w:
        if 'BULLISH' in w['bias']:
            acc = w['signals']['accumulation_signals']
            springs = w['signals']['springs_detected']
            strength = 0.5 + 0.3 * min(acc / 3.0, 1.0) + (0.2 if springs > 0 else 0)
            add_vote("Wyckoff", "BUY", min(strength, 1.0), f"{w['phase']} ({acc} acc signals, {springs} springs)")
        elif 'BEARISH' in w['bias']:
            dist = w['signals']['distribution_signals']
            upthrusts = w['signals']['upthrusts_detected']
            strength = 0.5 + 0.3 * min(dist / 3.0, 1.0) + (0.2 if upthrusts > 0 else 0)
            add_vote("Wyckoff", "SELL", min(strength, 1.0), f"{w['phase']} ({dist} dist signals, {upthrusts} upthrusts)")
        else:
            add_vote("Wyckoff", "NEUTRAL", 0.3, "Indeterminate phase")

    # S/R Vote
    if "error" not in sr and tick:
        price = tick.bid
        nearest_s = sr.get('nearest_support', 0)
        nearest_r = sr.get('nearest_resistance', 0)
        if nearest_s and nearest_r and price:
            dist_to_s = price - nearest_s
            dist_to_r = nearest_r - price
            total_dist = dist_to_s + dist_to_r
            if total_dist > 0:
                ratio_to_r = dist_to_r / total_dist
                if ratio_to_r > 0.6:
                    strength = min((ratio_to_r - 0.5) * 4, 1.0)
                    add_vote("S/R Levels", "BUY", strength, f"Near support ({nearest_s}), {ratio_to_r:.0%} to resistance")
                elif ratio_to_r < 0.4:
                    strength = min((0.5 - ratio_to_r) * 4, 1.0)
                    add_vote("S/R Levels", "SELL", strength, f"Near resistance ({nearest_r}), {1-ratio_to_r:.0%} to support")
                else:
                    add_vote("S/R Levels", "NEUTRAL", 0.4, "Mid-range between S/R")

    # Volume Profile Vote
    if "error" not in vp:
        pos = vp.get('price_position', '')
        if pos == 'below_value':
            strength = 0.7
            add_vote("Volume Profile", "BUY", strength, "Below value area (discount zone)")
        elif pos == 'above_value':
            strength = 0.7
            add_vote("Volume Profile", "SELL", strength, "Above value area (premium zone)")
        else:
            add_vote("Volume Profile", "NEUTRAL", 0.3, "In value area (fair price)")

    # Harmonic Patterns Vote
    if "error" not in hp and hp['total_found'] > 0:
        for p in hp['patterns'][:2]:
            strength = 0.6 if p.get('status') == 'active' else 0.3
            if p['direction'] == 'BULLISH':
                add_vote("Harmonic", "BUY", strength, f"{p['pattern']} pattern (entry: {p['entry_zone']})")
            else:
                add_vote("Harmonic", "SELL", strength, f"{p['pattern']} pattern (entry: {p['entry_zone']})")

    # Elliott Wave Vote
    if "error" not in ew:
        for wv in ew['waves'][:1]:
            if wv['status'] == 'forming':
                strength = 0.5
                if 'bullish' in wv['type']:
                    add_vote("Elliott Wave", "BUY", strength, f"Forming impulse (w5 target: {wv['price_levels']['wave_5_target']})")
                else:
                    add_vote("Elliott Wave", "SELL", strength, f"Forming impulse (w5 target: {wv['price_levels']['wave_5_target']})")
            else:
                add_vote("Elliott Wave", "NEUTRAL", 0.2, "Completed pattern or no clear count")

    # ════════════════════════════════════════════════
    # FINAL CALCULATION
    # ════════════════════════════════════════════════

    print(f"\n  {'-'*40}")
    print("  FINAL CONFLUENCE RESULT")
    print(f"  {'-'*40}")

    total_strength = votes['BUY'] + votes['SELL'] + votes['NEUTRAL']
    if total_strength > 0:
        buy_pct = votes['BUY'] / total_strength * 100
        sell_pct = votes['SELL'] / total_strength * 100
        neutral_pct = votes['NEUTRAL'] / total_strength * 100

        print(f"\n  BUY:     {votes['BUY']:.2f} ({buy_pct:.0f}%)")
        print(f"  SELL:    {votes['SELL']:.2f} ({sell_pct:.0f}%)")
        print(f"  NEUTRAL: {votes['NEUTRAL']:.2f} ({neutral_pct:.0f}%)")
        print(f"  TOTAL:   {total_strength:.2f}")

        # Check existing positions
        positions = mt5.positions_get(symbol=symbol) or []

        # Decision logic
        signal_strength = abs(buy_pct - sell_pct) / 100  # 0-1
        direction = "BUY" if buy_pct > sell_pct else "SELL"

        # Minimum threshold: need at least 20% conviction difference
        if signal_strength < 0.15:
            print(f"\n  ⚠ DECISION: NEUTRAL — Confluence too mixed ({signal_strength:.0%} conviction)")
            print(f"  No trade recommendation. Wait for clearer setup.")
            decision = "NEUTRAL"
        elif direction == "BUY" and buy_pct > 55:
            print(f"\n  ✅ DECISION: BULLISH ({buy_pct:.0f}% buy confidence, {signal_strength:.0%} conviction)")
            decision = "BUY"
        elif direction == "SELL" and sell_pct > 55:
            print(f"\n  🔴 DECISION: BEARISH ({sell_pct:.0f}% sell confidence, {signal_strength:.0%} conviction)")
            decision = "SELL"
        else:
            print(f"\n  ⚠ DECISION: NEUTRAL — Insufficient conviction")
            decision = "NEUTRAL"

        # If we have a clear signal and no opposite position exists
        if decision in ("BUY", "SELL"):
            has_opposing = any(
                (p.type == mt5.ORDER_TYPE_BUY and decision == "SELL") or
                (p.type == mt5.ORDER_TYPE_SELL and decision == "BUY")
                for p in positions
            )
            has_same = any(
                (p.type == mt5.ORDER_TYPE_BUY and decision == "BUY") or
                (p.type == mt5.ORDER_TYPE_SELL and decision == "SELL")
                for p in positions
            )

            if has_opposing:
                print(f"  ⚠ WARNING: Opposing position exists! Consider closing opposite first")
            elif has_same:
                print(f"  ℹ Existing position in same direction — consider adding")

            # Set SL/TP levels
            if tick:
                if decision == "BUY":
                    sl = sr.get('nearest_support', tick.bid * 0.99)
                    tp = sr.get('nearest_resistance', tick.ask * 1.01)
                    # ATR-based alternative
                    atr_est = abs(tick.ask - tick.bid) * 10
                    if sl and tick.bid - sl > atr_est * 3:
                        sl = tick.bid - atr_est * 2
                    if tp and tp - tick.ask < atr_est * 1.5:
                        tp = tick.ask + atr_est * 2
                else:
                    sl = sr.get('nearest_resistance', tick.bid * 1.01)
                    tp = sr.get('nearest_support', tick.bid * 0.99)
                    atr_est = abs(tick.ask - tick.bid) * 10
                    if sl and sl - tick.bid > atr_est * 3:
                        sl = tick.bid + atr_est * 2
                    if tp and tick.bid - tp < atr_est * 1.5:
                        tp = tick.bid - atr_est * 2

                rr = abs(tp - sl) > 0 and abs(tp - tick.bid if decision == "BUY" else tick.bid - tp) / abs(tick.bid - sl if decision == "BUY" else sl - tick.bid) if abs(tick.bid - sl if decision == "BUY" else sl - tick.bid) > 0 else 0
                print(f"\n  Suggested SL: {round(sl if decision == 'BUY' else sl, 2)}")
                print(f"  Suggested TP: {round(tp if decision == 'BUY' else tp, 2)}")
                print(f"  Est. RR Ratio: {rr:.2f}")
        else:
            print(f"\n  No trade — wait for confluence to strengthen")

        print(f"\n{'='*60}")

        # Return structured result
        return {
            "symbol": symbol,
            "price": {"bid": tick.bid, "ask": tick.ask} if tick else None,
            "decision": decision,
            "buy_confidence": round(buy_pct, 1),
            "sell_confidence": round(sell_pct, 1),
            "conviction": round(signal_strength * 100, 1),
            "votes": {k: round(v, 2) for k, v in votes.items()},
            "details": details,
            "positions_count": len(positions),
            "has_existing_position": len(positions) > 0,
        }
    else:
        return {"symbol": symbol, "error": "No analysis could be performed"}


if __name__ == "__main__":
    import sys

    symbols = ["BTCUSDm", "ETHUSDm"]

    print(f"\n{'#'*60}")
    print(f"  OMEGA AI - LIVE CONFLUENCE ANALYSIS")
    print(f"  Starting full analysis pipeline...")
    print(f"{'#'*60}")

    results = {}
    for sym in symbols:
    print(f"\n{'='*60}")
    print(f"  Analyzing: {sym}")
    print(f"{'='*60}")
        result = analyze_symbol(sym)
        results[sym] = result    print(f"\n{'='*60}")
    print(f"  SUMMARY")
    print(f"{'='*60}")
    for sym, r in results.items():
        dec = r.get('decision', 'ERROR')
        if dec == 'BUY':
            print(f"  {sym}: [BUY] BULLISH ({r['buy_confidence']:.0f}% confidence)")
        elif dec == 'SELL':
            print(f"  {sym}: [SELL] BEARISH ({r['sell_confidence']:.0f}% confidence)")
        else:
            print(f"  {sym}: WARNING NEUTRAL - no trade")
