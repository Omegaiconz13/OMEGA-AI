"""
Harmonic Pattern Detection
Detects Gartley, Bat, Butterfly, Crab, Cypher, and Shark patterns.
Based on Fibonacci retracement relationships between swing points.
"""
import numpy as np
import pandas as pd

# Fibonacci ratio ranges for each pattern (min, max)
PATTERN_DEFS = {
    "Gartley": {
        "XAB": (0.382, 0.618),    # B retraces 38.2-61.8% of XA
        "ABC": (0.382, 0.886),     # C retraces 38.2-88.6% of AB
        "BCD": (1.13, 1.618),      # D extends 113-161.8% of BC
        "XAD": (0.618, 0.786),     # D retraces 61.8-78.6% of XA
    },
    "Bat": {
        "XAB": (0.382, 0.5),
        "ABC": (0.382, 0.886),
        "BCD": (1.618, 2.618),
        "XAD": (0.886, 0.886),
    },
    "Butterfly": {
        "XAB": (0.618, 0.786),
        "ABC": (0.382, 0.886),
        "BCD": (1.618, 2.24),
        "XAD": (1.27, 1.618),
    },
    "Crab": {
        "XAB": (0.382, 0.618),
        "ABC": (0.382, 0.886),
        "BCD": (2.618, 3.618),
        "XAD": (1.618, 1.618),
    },
    "Cypher": {
        "XAB": (0.382, 0.618),
        "ABC": (1.13, 1.414),
        "BCD": (1.272, 2.0),
        "XAD": (0.786, 0.786),
    },
    "Shark": {
        "XAB": (0.382, 0.618),
        "ABC": (0.886, 1.13),
        "BCD": (1.13, 1.618),
        "XAD": (0.886, 1.13),
    },
}


def find_patterns(ohlc: pd.DataFrame) -> dict:
    """
    Scan for harmonic patterns in OHLC data.
    
    Returns list of detected patterns with entry zones and targets.
    """
    df = ohlc.copy()
    highs = df['high'].values
    lows = df['low'].values
    closes = df['close'].values
    n = len(df)
    
    if n < 30:
        return {"error": "Need at least 30 bars"}
    
    # Find swing points (pivots)
    swing_highs = []  # list of (index, price)
    swing_lows = []
    
    for i in range(2, n - 2):
        if highs[i] == max(highs[i-2:i+3]):
            swing_highs.append((i, highs[i]))
        if lows[i] == min(lows[i-2:i+3]):
            swing_lows.append((i, lows[i]))
    
    if len(swing_highs) < 5 or len(swing_lows) < 5:
        return {"patterns": [], "message": "Not enough swing points"}
    
    # Merge swings in chronological order
    swings = []
    sh_idx = 0
    sl_idx = 0
    while sh_idx < len(swing_highs) or sl_idx < len(swing_lows):
        next_sh = swing_highs[sh_idx][0] if sh_idx < len(swing_highs) else float('inf')
        next_sl = swing_lows[sl_idx][0] if sl_idx < len(swing_lows) else float('inf')
        if next_sh < next_sl:
            swings.append(("high", swing_highs[sh_idx][0], swing_highs[sh_idx][1]))
            sh_idx += 1
        else:
            swings.append(("low", swing_lows[sl_idx][0], swing_lows[sl_idx][1]))
            sl_idx += 1
    
    if len(swings) < 10:
        return {"patterns": [], "message": "Not enough alternating swings"}
    
    # Detect XABCD patterns
    detected = []
    current_price = closes[-1]
    
    for i in range(len(swings) - 4):
        x_type, x_idx, x_price = swings[i]
        a_type, a_idx, a_price = swings[i+1]
        b_type, b_idx, b_price = swings[i+2]
        c_type, c_idx, c_price = swings[i+3]
        d_type, d_idx, d_price = swings[i+4]
        
        # Must alternate: high, low, high, low, high (bearish) or vice versa (bullish)
        if not (x_type != a_type != b_type != c_type != d_type):
            continue
        
        is_bullish = x_type == "low"  # X is low → pattern is bullish
        
        # Calculate leg lengths
        xa = abs(x_price - a_price)
        ab = abs(a_price - b_price)
        bc = abs(b_price - c_price)
        
        if xa == 0 or ab == 0:
            continue
        
        # Fibonacci ratios
        xab_ratio = ab / xa
        abc_ratio = bc / ab
        
        # Try each pattern
        for pattern_name, rules in PATTERN_DEFS.items():
            xab_min, xab_max = rules["XAB"]
            abc_min, abc_max = rules["ABC"]
            bcd_min, bcd_max = rules["BCD"]
            xad_min, xad_max = rules["XAD"]
            
            # Check XAB and ABC conditions first
            if not (xab_min <= xab_ratio <= xab_max):
                continue
            if not (abc_min <= abc_ratio <= abc_max):
                continue
            
            # Calculate CD leg and XAD
            cd = bc * np.mean([bcd_min, bcd_max])
            
            if is_bullish:
                d_proj = c_price - cd
                if x_price > 0:
                    xad_ratio = abs(d_proj - x_price) / abs(a_price - x_price)
                else:
                    xad_ratio = 0
            else:
                d_proj = c_price + cd
                if x_price > 0:
                    xad_ratio = abs(x_price - d_proj) / abs(x_price - a_price)
                else:
                    xad_ratio = 0
            
            # Check if D retracement fits
            if not (xad_min <= xad_ratio <= xad_max):
                continue
            
            # Check if CD leg fits
            cd_actual = abs(c_price - d_proj)
            bc_range = bc * 0.1
            if abs(cd_actual - bc * ((bcd_min + bcd_max) / 2)) > bc_range * 5:
                continue
            
            # Pattern detected!
            entry_price = round(float(d_proj), 5)
            stop_loss = round(float(a_price if is_bullish else a_price), 5)
            
            # Calculate targets
            if is_bullish:
                tp1 = round(float(c_price - (d_proj - c_price) * 0.382), 5)
                tp2 = round(float(a_price), 5)
                tp3 = round(float(x_price), 5)
            else:
                tp1 = round(float(c_price + (c_price - d_proj) * 0.382), 5)
                tp2 = round(float(a_price), 5)
                tp3 = round(float(x_price), 5)
            
            # Check if pattern is forming (D not yet reached) or completed
            status = "forming" if (is_bullish and current_price > entry_price) or \
                                  (not is_bullish and current_price < entry_price) else "completed" if \
                                  (is_bullish and current_price <= entry_price * 0.98) or \
                                  (not is_bullish and current_price >= entry_price * 1.02) else "active"
            
            if status != "completed":  # Only show active/forming patterns
                detected.append({
                    "pattern": pattern_name,
                    "direction": "BULLISH" if is_bullish else "BEARISH",
                    "status": status,
                    "entry_zone": round(float(entry_price), 5),
                    "stop_loss": round(float(stop_loss), 5),
                    "targets": {
                        "tp1": tp1,
                        "tp2": tp2,
                        "tp3": tp3,
                    },
                    "swing_points": {
                        "X": round(float(x_price), 5),
                        "A": round(float(a_price), 5),
                        "B": round(float(b_price), 5),
                        "C": round(float(c_price), 5),
                    },
                    "fib_ratios": {
                        "XAB": round(xab_ratio, 3),
                        "ABC": round(abc_ratio, 3),
                        "XAD": round(xad_ratio, 3),
                    }
                })
            
            break  # Only match first pattern per swing set
    
    # De-duplicate similar patterns
    unique = []
    for p in detected:
        key = f"{p['pattern']}_{p['direction']}_{round(p['entry_zone'], 2)}"
        if key not in [f"{u['pattern']}_{u['direction']}_{round(u['entry_zone'], 2)}" for u in unique]:
            unique.append(p)
    
    return {
        "current_price": round(float(current_price), 5),
        "patterns": unique[:10],
        "total_found": len(unique),
    }
