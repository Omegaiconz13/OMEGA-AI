"""
Smart Money Concepts (SMC) Analysis Service
Integrates the smart-money-concepts library to provide ICT/institutional
market structure analysis: Order Blocks, Fair Value Gaps, Liquidity,
Break of Structure, and more.
"""
import sys
from pathlib import Path

# Add the copied SMC module to path
smc_path = Path(__file__).parent / "smc_module"
if smc_path.exists():
    sys.path.insert(0, str(smc_path))

import numpy as np
import pandas as pd

try:
    from smartmoneyconcepts.smc import smc
    HAS_SMC = True
except ImportError:
    HAS_SMC = False

import MetaTrader5 as mt5


def fetch_ohlc_data(symbol: str, timeframe: str = "H1", bars: int = 200) -> pd.DataFrame | None:
    """Fetch OHLC data from MT5 and return as a pandas DataFrame."""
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

    df = pd.DataFrame(rates)
    df.rename(columns={"tick_volume": "volume"}, inplace=True)
    
    # Ensure required columns exist
    if "volume" not in df.columns:
        df["volume"] = 0
    
    # Ensure proper types
    for col in ["open", "high", "low", "close"]:
        df[col] = df[col].astype(float)
    
    return df


def run_smc_analysis(symbol: str, timeframe: str = "H1", bars: int = 200) -> dict:
    """Run all SMC indicators on a symbol and return structured results."""
    if not HAS_SMC:
        return {"error": "smart-money-concepts library not available"}

    # Fetch data
    ohlc = fetch_ohlc_data(symbol, timeframe, bars)
    if ohlc is None or len(ohlc) < 50:
        return {"error": f"Not enough data for {symbol} on {timeframe}"}

    try:
        # ---- Swing Highs/Lows (market structure) ----
        swing_length = min(50, len(ohlc) // 4)
        swing_data = smc.swing_highs_lows(ohlc, swing_length=swing_length)
        
        # Extract swing highs and lows as lists
        swing_highs_idx = np.where(swing_data["HighLow"] == 1)[0]
        swing_lows_idx = np.where(swing_data["HighLow"] == -1)[0]
        
        current_swing_high = None
        current_swing_low = None
        if len(swing_highs_idx) > 0:
            current_swing_high = float(ohlc.iloc[swing_highs_idx[-1]]["high"])
        if len(swing_lows_idx) > 0:
            current_swing_low = float(ohlc.iloc[swing_lows_idx[-1]]["low"])

        # ---- Fair Value Gaps ----
        fvg_data = smc.fvg(ohlc, join_consecutive=True)
        fvg_indices = np.where(fvg_data["FVG"] != 0)[0]
        fvg_list = []
        for idx in fvg_indices[-10:]:  # Last 10 FVGs
            fvg_list.append({
                "index": int(idx),
                "top": round(float(fvg_data["Top"].iloc[idx]), 5),
                "bottom": round(float(fvg_data["Bottom"].iloc[idx]), 5),
                "mitigated": bool(fvg_data["MitigatedIndex"].iloc[idx] > 0) if "MitigatedIndex" in fvg_data.columns else False,
            })

        # ---- Break of Structure / Change of Character ----
        bos_data = smc.bos_choch(ohlc, swing_data, close_break=True)
        bos_indices = np.where(bos_data["BOS"] == 1)[0]
        choch_indices = np.where(bos_data["CHOCH"] == 1)[0]
        
        latest_bos = int(bos_indices[-1]) if len(bos_indices) > 0 else None
        latest_choch = int(choch_indices[-1]) if len(choch_indices) > 0 else None
        
        # ---- Order Blocks ----
        ob_data = smc.ob(ohlc, swing_data, close_mitigation=False)
        ob_buy_indices = np.where(ob_data["OB"] == 1)[0]
        ob_sell_indices = np.where(ob_data["OB"] == -1)[0]
        ob_list = []
        for idx in ob_buy_indices[-5:]:
            ob_list.append({
                "type": "BUY",
                "index": int(idx),
                "top": round(float(ob_data["Top"].iloc[idx]), 5),
                "bottom": round(float(ob_data["Bottom"].iloc[idx]), 5),
                "mitigated": bool(ob_data["MitigatedIndex"].iloc[idx] > 0),
            })
        for idx in ob_sell_indices[-5:]:
            ob_list.append({
                "type": "SELL",
                "index": int(idx),
                "top": round(float(ob_data["Top"].iloc[idx]), 5),
                "bottom": round(float(ob_data["Bottom"].iloc[idx]), 5),
                "mitigated": bool(ob_data["MitigatedIndex"].iloc[idx] > 0),
            })

        # ---- Liquidity ----
        liq_data = smc.liquidity(ohlc, swing_data, range_percent=0.01)
        liq_swept_indices = np.where(liq_data["Swept"] == 1)[0]
        liq_list = []
        for idx in liq_swept_indices[-10:]:
            liq_list.append({
                "index": int(idx),
                "level": round(float(liq_data["Level"].iloc[idx]), 5),
                "direction": "high",  # Liquidity sweeps always target the opposite direction
            })
        
        # Un-swept liquidity levels (potential targets)
        # Liquidity = 1 means buy-side liquidity (above price), -1 means sell-side (below price)
        unswept_highs = np.where((liq_data["Liquidity"] == 1) & (liq_data["Swept"] == 0))[0]
        unswept_lows = np.where((liq_data["Liquidity"] == -1) & (liq_data["Swept"] == 0))[0]
        unswept = []
        for idx in unswept_highs[-5:]:
            unswept.append({"type": "high", "level": round(float(liq_data["Level"].iloc[idx]), 5)})
        for idx in unswept_lows[-5:]:
            unswept.append({"type": "low", "level": round(float(liq_data["Level"].iloc[idx]), 5)})

        # ---- Current price ----
        current_price = float(ohlc.iloc[-1]["close"])

        # ---- Determine market structure ----
        # Simple trend detection based on recent swing highs/lows
        recent_highs = ohlc.iloc[-20:]["high"].values
        recent_lows = ohlc.iloc[-20:]["low"].values
        
        higher_highs = len(recent_highs) > 3 and recent_highs[-1] > recent_highs[len(recent_highs)//2]
        higher_lows = len(recent_lows) > 3 and recent_lows[-1] > recent_lows[len(recent_lows)//2]
        
        if higher_highs and higher_lows:
            market_structure = "BULLISH (Higher Highs + Higher Lows)"
        elif not higher_highs and not higher_lows:
            market_structure = "BEARISH (Lower Highs + Lower Lows)"
        else:
            market_structure = "NEUTRAL / RANGING"

        # ---- Build summary ----
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "bars_analyzed": len(ohlc),
            "current_price": round(current_price, 5),
            "market_structure": market_structure,
            "swing_levels": {
                "current_swing_high": current_swing_high,
                "current_swing_low": current_swing_low,
                "last_bos_index": latest_bos,
                "last_choch_index": latest_choch,
            },
            "fair_value_gaps": {
                "count": len(fvg_list),
                "recent": fvg_list,
            },
            "order_blocks": {
                "count": len(ob_list),
                "recent": ob_list,
            },
            "liquidity": {
                "swept_count": len(liq_list),
                "swept": liq_list,
                "unswept_levels": unswept,
            },
        }

    except Exception as e:
        return {"error": f"SMC analysis failed: {str(e)}"}
