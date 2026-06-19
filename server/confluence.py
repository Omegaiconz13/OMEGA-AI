"""
Confluence Engine — Omega AI Multi-Strategy Consensus Scorer
Cross-references all 6 analysis engines (SMC, Wyckoff, S/R, Volume Profile,
Harmonic Patterns, Elliott Wave) into a unified BUY/SELL/NEUTRAL signal
with weighted confidence scoring and automated SL/TP levels.
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import MetaTrader5 as mt5

sys.path.insert(0, str(Path(__file__).parent))

from smc_analysis import run_smc_analysis, HAS_SMC
from analysis import wyckoff, support_resistance, harmonic_patterns, elliott_wave, volume_profile

# ─── Types ─────────────────────────────────────────────────────

Vote = dict  # {"source": str, "vote": str, "strength": float, "reason": str}


# ─── Data Fetching ────────────────────────────────────────────

# Reuse the canonical fetch function from smc_analysis
from smc_analysis import fetch_ohlc_data as fetch_ohlc


def _ensure_mt5_initialized():
    """Ensure MT5 is initialized before data fetching."""
    if mt5.account_info() is None:
        from dotenv import load_dotenv
        import os
        env_path = Path(__file__).parent.parent / '.env'
        if env_path.exists():
            load_dotenv(env_path)
        login = int(os.getenv('LOGIN', 0))
        password = os.getenv('PASSWORD', '')
        server = os.getenv('SERVER', '')
        if login and password:
            mt5.initialize(login=login, password=password, server=server)
        else:
            mt5.initialize()


def calculate_atr(ohlc: pd.DataFrame, period: int = 14) -> float:
    """Calculate ATR from OHLC data to use for dynamic SL/TP sizing."""
    high = ohlc['high'].values
    low = ohlc['low'].values
    close = ohlc['close'].values
    prev_close = np.roll(close, 1)
    prev_close[0] = close[0]
    tr = np.maximum(
        high - low,
        np.maximum(
            np.abs(high - prev_close),
            np.abs(low - prev_close)
        )
    )
    return float(np.mean(tr[-period:])) if len(tr) >= period else float(np.mean(tr))


# ─── Individual Analysis Runners ──────────────────────────────

def run_smc(symbol: str) -> dict:
    """Run SMC analysis, return structured result or error dict."""
    if not HAS_SMC:
        return {"_status": "error", "_error": "SMC library not available"}
    try:
        result = run_smc_analysis(symbol, "H1", 200)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


def run_wyckoff(symbol: str, ohlc: pd.DataFrame) -> dict:
    """Run Wyckoff analysis, return structured result."""
    try:
        result = wyckoff.analyze_phases(ohlc)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


def run_sr(symbol: str, ohlc: pd.DataFrame) -> dict:
    """Run Support/Resistance analysis."""
    try:
        result = support_resistance.find_levels(ohlc)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


def run_volume_profile(symbol: str, ohlc: pd.DataFrame) -> dict:
    """Run Volume Profile analysis."""
    try:
        result = volume_profile.analyze(ohlc)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


def run_harmonic(symbol: str, ohlc: pd.DataFrame) -> dict:
    """Run Harmonic Pattern analysis."""
    try:
        result = harmonic_patterns.find_patterns(ohlc)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


def run_elliott(symbol: str, ohlc: pd.DataFrame) -> dict:
    """Run Elliott Wave analysis (needs more bars)."""
    try:
        result = elliott_wave.count_waves(ohlc)
        if "error" in result:
            return {"_status": "error", "_error": result["error"]}
        result["_status"] = "ok"
        return result
    except Exception as e:
        return {"_status": "error", "_error": str(e)}


# ─── Voting Logic ────────────────────────────────────────────

VOTE_WEIGHTS = {
    "SMC": 1.2,       # Highest weight — institutional footprint
    "Wyckoff": 1.0,   # Phase detection context
    "S/R": 1.0,       # Key level proximity
    "VolumeProfile": 0.8,  # Value area context
    "Harmonic": 0.6,   # Pattern confirmation (rare)
    "Elliott": 0.5,    # Wave count (speculative)
}

MAX_CONFIDENCE = sum(VOTE_WEIGHTS.values())


def vote_from_smc(smc_result: dict) -> list[Vote]:
    """Extract votes from SMC analysis."""
    votes = []
    if smc_result.get("_status") != "ok":
        return votes

    ms = smc_result.get("market_structure", "")
    unswept = smc_result.get("liquidity", {}).get("unswept_levels", [])

    if "BULLISH" in ms:
        boost = 0.2 if any(l.get("type") == "high" for l in unswept) else 0
        votes.append({
            "source": "SMC", "vote": "BUY",
            "strength": min(1.0 + boost, 1.2),
            "reason": f"{ms} with {len(unswept)} unswept levels"
        })
    elif "BEARISH" in ms:
        boost = 0.2 if any(l.get("type") == "low" for l in unswept) else 0
        votes.append({
            "source": "SMC", "vote": "SELL",
            "strength": min(1.0 + boost, 1.2),
            "reason": f"{ms} with {len(unswept)} unswept levels"
        })
    else:
        votes.append({
            "source": "SMC", "vote": "NEUTRAL",
            "strength": 0.5, "reason": "Ranging market structure"
        })
    return votes


def vote_from_wyckoff(w_result: dict) -> list[Vote]:
    """Extract votes from Wyckoff analysis."""
    votes = []
    if w_result.get("_status") != "ok":
        return votes

    bias = w_result.get("bias", "")
    phase = w_result.get("phase", "")

    if "BULLISH" in bias:
        acc = w_result.get("signals", {}).get("accumulation_signals", 0)
        springs = w_result.get("signals", {}).get("springs_detected", 0)
        sos = w_result.get("signals", {}).get("sign_of_strength", 0)
        strength = 0.5 + 0.15 * min(acc, 3) + (0.15 if springs > 0 else 0) + (0.1 if sos >= 2 else 0)
        votes.append({
            "source": "Wyckoff", "vote": "BUY",
            "strength": min(strength, 1.0),
            "reason": f"{phase} (acc={acc}, springs={springs})"
        })
    elif "BEARISH" in bias:
        dist = w_result.get("signals", {}).get("distribution_signals", 0)
        upthrusts = w_result.get("signals", {}).get("upthrusts_detected", 0)
        sow = w_result.get("signals", {}).get("sign_of_weakness", 0)
        strength = 0.5 + 0.15 * min(dist, 3) + (0.15 if upthrusts > 0 else 0) + (0.1 if sow >= 2 else 0)
        votes.append({
            "source": "Wyckoff", "vote": "SELL",
            "strength": min(strength, 1.0),
            "reason": f"{phase} (dist={dist}, upthrusts={upthrusts})"
        })
    else:
        votes.append({
            "source": "Wyckoff", "vote": "NEUTRAL",
            "strength": 0.3, "reason": "Indeterminate phase"
        })
    return votes


def vote_from_sr(sr_result: dict, current_price: float) -> list[Vote]:
    """Extract votes from Support/Resistance analysis."""
    votes = []
    if sr_result.get("_status") != "ok":
        return votes

    nearest_s = sr_result.get("nearest_support", 0)
    nearest_r = sr_result.get("nearest_resistance", 0)

    if nearest_s and nearest_r and current_price:
        dist_to_s = current_price - nearest_s
        dist_to_r = nearest_r - current_price
        total = dist_to_s + dist_to_r
        if total > 0:
            ratio = dist_to_r / total  # 0=at resistance, 1=at support
            if ratio > 0.55:
                strength = min((ratio - 0.5) * 5, 1.0)
                votes.append({
                    "source": "S/R", "vote": "BUY",
                    "strength": strength,
                    "reason": f"Near support ${nearest_s:,.2f}"
                })
            elif ratio < 0.45:
                strength = min((0.5 - ratio) * 5, 1.0)
                votes.append({
                    "source": "S/R", "vote": "SELL",
                    "strength": strength,
                    "reason": f"Near resistance ${nearest_r:,.2f}"
                })
            else:
                votes.append({
                    "source": "S/R", "vote": "NEUTRAL",
                    "strength": 0.4, "reason": "Mid-range between S/R"
                })
    else:
        votes.append({"source": "S/R", "vote": "NEUTRAL", "strength": 0.3, "reason": "No clear levels"})
    return votes


def vote_from_volume_profile(vp_result: dict) -> list[Vote]:
    """Extract votes from Volume Profile analysis."""
    votes = []
    if vp_result.get("_status") != "ok":
        return votes

    pos = vp_result.get("price_position", "")
    if pos == "below_value":
        votes.append({
            "source": "VolumeProfile", "vote": "BUY",
            "strength": 0.7,
            "reason": f"Below value area (VAL={vp_result.get('value_area_low', '?')})"
        })
    elif pos == "above_value":
        votes.append({
            "source": "VolumeProfile", "vote": "SELL",
            "strength": 0.7,
            "reason": f"Above value area (VAH={vp_result.get('value_area_high', '?')})"
        })
    else:
        votes.append({
            "source": "VolumeProfile", "vote": "NEUTRAL",
            "strength": 0.3,
            "reason": f"In value area (POC={vp_result.get('point_of_control', '?')})"
        })
    return votes


def vote_from_harmonic(hp_result: dict) -> list[Vote]:
    """Extract votes from Harmonic Pattern analysis."""
    votes = []
    if hp_result.get("_status") != "ok":
        return votes

    if hp_result.get("total_found", 0) == 0:
        return votes  # No patterns = no vote (doesn't add NEUTRAL)

    for p in hp_result.get("patterns", [])[:2]:
        strength = 0.6 if p.get("status") == "active" else 0.3
        if p.get("direction") == "BULLISH":
            votes.append({
                "source": "Harmonic", "vote": "BUY",
                "strength": strength,
                "reason": f"{p['pattern']} at ${p.get('entry_zone', '?')}"
            })
        else:
            votes.append({
                "source": "Harmonic", "vote": "SELL",
                "strength": strength,
                "reason": f"{p['pattern']} at ${p.get('entry_zone', '?')}"
            })
    return votes


def vote_from_elliott(ew_result: dict) -> list[Vote]:
    """Extract votes from Elliott Wave analysis."""
    votes = []
    if ew_result.get("_status") != "ok":
        return votes

    for wv in ew_result.get("waves", [])[:1]:
        if wv.get("status") == "forming":
            direction = "BUY" if "bullish" in wv.get("type", "") else "SELL"
            votes.append({
                "source": "Elliott", "vote": direction,
                "strength": 0.5,
                "reason": f"Forming {wv['type']} (W5: ${wv.get('price_levels', {}).get('wave_5_target', '?'):,.2f})"
            })
        else:
            votes.append({
                "source": "Elliott", "vote": "NEUTRAL",
                "strength": 0.2, "reason": "No clear impulse forming"
            })
    if not votes:
        votes.append({
            "source": "Elliott", "vote": "NEUTRAL",
            "strength": 0.2, "reason": ew_result.get("message", "Wave count inconclusive")
        })
    return votes


# ─── SL/TP from S/R Levels ──────────────────────────────────

def suggest_sltp(sr_result: dict, tick, decision: str, ohlc: pd.DataFrame = None) -> dict:
    """Suggest SL and TP levels based on S/R analysis and real ATR."""
    if sr_result.get("_status") != "ok" or tick is None:
        return {"sl": None, "tp": None, "rr_ratio": 0}

    price = tick.bid
    nearest_s = sr_result.get("nearest_support", 0)
    nearest_r = sr_result.get("nearest_resistance", 0)

    # Use real ATR from OHLC data for dynamic SL/TP sizing
    atr = calculate_atr(ohlc) if ohlc is not None and len(ohlc) >= 14 else (price * 0.005)

    if decision == "BUY":
        # SL: min(support level, 2*ATR below price)
        sl = nearest_s if nearest_s and 0 < (price - nearest_s) < atr * 3 else price - atr * 2
        # TP: nearest resistance level or 3*ATR above
        tp = nearest_r if nearest_r and (nearest_r - price) > atr * 1.2 else price + atr * 3
    elif decision == "SELL":
        sl = nearest_r if nearest_r and 0 < (nearest_r - price) < atr * 3 else price + atr * 2
        tp = nearest_s if nearest_s and (price - nearest_s) > atr * 1.2 else price - atr * 3
    else:
        return {"sl": None, "tp": None, "rr_ratio": 0}

    sl_distance = abs(price - sl)
    tp_distance = abs(tp - price)
    rr_ratio = round(tp_distance / sl_distance, 2) if sl_distance > atr * 0.3 else 0  # Min viable distance

    return {"sl": round(sl, 2), "tp": round(tp, 2), "rr_ratio": rr_ratio}


# ═══════════════════════════════════════════════════════════════
# ─── MAIN CONFLUENCE FUNCTION ─────────────────────────────────
# ═══════════════════════════════════════════════════════════════

def analyze_symbol(
    symbol: str,
    timeframe: str = "H1",
    verbose: bool = False
) -> dict:
    """
    Run full confluence analysis on a symbol.

    Returns a structured result with:
      - All individual analysis results
      - Weighted consensus vote (BUY/SELL/NEUTRAL)
      - Confidence percentages
      - Suggested SL/TP levels
      - Aggregated reasoning
    """
    _ensure_mt5_initialized()
    mt5.symbol_select(symbol, True)
    tick = mt5.symbol_info_tick(symbol)

    # Fetch data (300 bars for Elliott Wave which needs 60+)
    ohlc = fetch_ohlc(symbol, timeframe, 300)
    if ohlc is None or len(ohlc) < 60:
        return {"symbol": symbol, "_status": "error", "_error": f"Not enough data for {symbol}"}

    current_price = float(ohlc.iloc[-1]["close"])

    # Run all analyses
    smc_result = run_smc(symbol)
    wyckoff_result = run_wyckoff(symbol, ohlc)
    sr_result = run_sr(symbol, ohlc)
    vp_result = run_volume_profile(symbol, ohlc)
    harmonic_result = run_harmonic(symbol, ohlc)
    elliott_result = run_elliott(symbol, ohlc)

    # Collect votes from each engine
    all_votes = []
    all_votes.extend(vote_from_smc(smc_result))
    all_votes.extend(vote_from_wyckoff(wyckoff_result))
    all_votes.extend(vote_from_sr(sr_result, current_price))
    all_votes.extend(vote_from_volume_profile(vp_result))
    all_votes.extend(vote_from_harmonic(harmonic_result))
    all_votes.extend(vote_from_elliott(elliott_result))

    # Weighted consensus calculation
    weighted_scores = {"BUY": 0.0, "SELL": 0.0, "NEUTRAL": 0.0}
    raw_scores = {"BUY": 0, "SELL": 0, "NEUTRAL": 0}
    active_engines = 0

    for vote in all_votes:
        source = vote["source"]
        v = vote["vote"]
        s = vote["strength"]
        weight = VOTE_WEIGHTS.get(source, 0.5)

        weighted_scores[v] += s * weight
        raw_scores[v] += 1
        active_engines += 1

    # Total possible confidence
    total_weighted = sum(weighted_scores.values())
    total_possible = sum(v * VOTE_WEIGHTS.get(k, 0.5)
                         for v in [1.0]  # max strength
                         for k in VOTE_WEIGHTS)

    if total_weighted > 0:
        buy_conf = round(weighted_scores["BUY"] / total_weighted * 100, 1)
        sell_conf = round(weighted_scores["SELL"] / total_weighted * 100, 1)
        neutral_conf = round(weighted_scores["NEUTRAL"] / total_weighted * 100, 1)
        conviction = round(abs(buy_conf - sell_conf), 1)
    else:
        buy_conf = sell_conf = neutral_conf = conviction = 0

    # Determine decision
    if buy_conf > sell_conf and buy_conf > 50 and conviction >= 15:
        decision = "BUY"
        confidence = buy_conf
    elif sell_conf > buy_conf and sell_conf > 50 and conviction >= 15:
        decision = "SELL"
        confidence = sell_conf
    else:
        decision = "NEUTRAL"
        confidence = max(buy_conf, sell_conf)

    # Suggest SL/TP if actionable (use the fetched OHLC for ATR calculation)
    sltp = suggest_sltp(sr_result, tick, decision, ohlc)

    # Check existing positions
    existing_positions = []
    try:
        positions = mt5.positions_get(symbol=symbol) or []
        for p in positions:
            existing_positions.append({
                "ticket": p.ticket,
                "type": "BUY" if p.type == mt5.ORDER_TYPE_BUY else "SELL",
                "volume": p.volume,
                "open_price": p.price_open,
                "current_price": p.price_current,
                "sl": p.sl,
                "tp": p.tp,
                "profit": round(p.profit, 2),
            })
    except Exception:
        pass

    # Build engine status summary
    engines = {
        "smc": {"status": smc_result.get("_status"), "market_structure": smc_result.get("market_structure") if smc_result.get("_status") == "ok" else None},
        "wyckoff": {"status": wyckoff_result.get("_status"), "phase": wyckoff_result.get("phase") if wyckoff_result.get("_status") == "ok" else None},
        "support_resistance": {"status": sr_result.get("_status"), "nearest_support": sr_result.get("nearest_support"), "nearest_resistance": sr_result.get("nearest_resistance")},
        "volume_profile": {"status": vp_result.get("_status"), "price_position": vp_result.get("price_position") if vp_result.get("_status") == "ok" else None},
        "harmonic": {"status": harmonic_result.get("_status"), "patterns_found": harmonic_result.get("total_found", 0)},
        "elliott_wave": {"status": elliott_result.get("_status"), "impulses": elliott_result.get("total_impulses", 0)},
    }

    return {
        "_status": "ok",
        "symbol": symbol,
        "timeframe": timeframe,
        "current_price": round(current_price, 2),
        "bid": round(tick.bid, 2) if tick else None,
        "ask": round(tick.ask, 2) if tick else None,

        "decision": decision,
        "confidence_pct": confidence,
        "conviction_pct": conviction,
        "buy_confidence_pct": buy_conf,
        "sell_confidence_pct": sell_conf,
        "neutral_confidence_pct": neutral_conf,

        "engines": engines,
        "votes": all_votes,
        "weighted_scores": {k: round(v, 2) for k, v in weighted_scores.items()},

        "suggested_sl": sltp.get("sl"),
        "suggested_tp": sltp.get("tp"),
        "suggested_rr_ratio": sltp.get("rr_ratio", 0),

        "active_engines": active_engines,
        "existing_positions": existing_positions,
        "timestamp": str(pd.Timestamp.now()),
    }


# ─── CLI Runner ──────────────────────────────────────────────

if __name__ == "__main__":
    import sys as _sys
    symbols = _sys.argv[1:] if len(_sys.argv) > 1 else ["BTCUSDm", "ETHUSDm"]

    print("=" * 60)
    print("  OMEGA AI - CONFLUENCE ENGINE")
    print("=" * 60)

    for sym in symbols:
        print(f"\n  Analyzing {sym}...")
        result = analyze_symbol(sym, verbose=True)

        if result.get("_status") != "ok":
            print(f"  ERROR: {result.get('_error', 'Unknown')}")
            continue

        print(f"\n  {'='*56}")
        print(f"  RESULT: {result['symbol']}")
        print(f"  {'='*56}")
        print(f"  Price: ${result['current_price']:,.2f}")
        print(f"  Decision: {result['decision']}")
        print(f"  Confidence: {result['confidence_pct']:.0f}%")
        print(f"  Conviction: {result['conviction_pct']:.0f}%")
        print(f"  Buy:{result['buy_confidence_pct']:.0f}% Sell:{result['sell_confidence_pct']:.0f}% Neut:{result['neutral_confidence_pct']:.0f}%")

        print(f"\n  Engines:")
        for name, eng in result['engines'].items():
            st = eng.get('status', '?')
            info = ""
            if name == 'smc' and eng.get('market_structure'):
                info = eng['market_structure']
            elif name == 'wyckoff' and eng.get('phase'):
                info = eng['phase']
            elif name == 'support_resistance':
                info = f"S:{eng.get('nearest_support','?')} R:{eng.get('nearest_resistance','?')}"
            elif name == 'volume_profile' and eng.get('price_position'):
                info = eng['price_position']
            elif name == 'harmonic':
                info = f"{eng.get('patterns_found',0)} patterns"
            elif name == 'elliott_wave':
                info = f"{eng.get('impulses',0)} impulses"
            icon = "+" if st == "ok" else "x"
            print(f"    {icon} {name:20s} {info[:40]}")

        if result.get('suggested_sl'):
            print(f"\n  Suggested SL: ${result['suggested_sl']:,.2f}")
            print(f"  Suggested TP: ${result['suggested_tp']:,.2f}")
            print(f"  RR Ratio: {result['suggested_rr_ratio']}")

        if result.get('existing_positions'):
            for p in result['existing_positions']:
                print(f"\n  Open Position: {p['type']} {p['volume']} lot @ ${p['open_price']:,.2f} (P&L: ${p['profit']})")

        print(f"\n  Votes:")
        for vote in result['votes']:
            v = vote['vote']
            s = vote['strength']
            r = vote['reason'][:50]
            print(f"    {vote['source']:15s} -> {v:8s} str={s:.2f}  {r}")
