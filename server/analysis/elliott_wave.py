"""
Elliott Wave Analysis
Basic Elliott Wave counting — detects impulse waves (1-2-3-4-5) and corrective waves (A-B-C).
"""
import numpy as np
import pandas as pd


def count_waves(ohlc: pd.DataFrame) -> dict:
    """
    Perform basic Elliott Wave count on OHLC data.
    """
    df = ohlc.copy()
    highs = df['high'].values
    lows = df['low'].values
    closes = df['close'].values
    n = len(df)

    if n < 60:
        return {"error": "Need at least 60 bars for Elliott Wave analysis"}

    # Find significant swing points (wider lookback)
    swing_highs = []
    swing_lows = []
    for i in range(5, n - 5):
        if highs[i] == max(highs[i-5:i+6]):
            swing_highs.append((i, highs[i]))
        if lows[i] == min(lows[i-5:i+6]):
            swing_lows.append((i, lows[i]))

    if len(swing_highs) < 6 or len(swing_lows) < 6:
        return {"waves": [], "message": "Not enough swing points for wave count"}

    # Merge into chronological order
    swings = []
    sh_idx = sl_idx = 0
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
        return {"waves": [], "message": "Not enough alternating swings"}

    waves = []
    current_price = closes[-1]

    # Detect 5-wave impulse patterns
    for i in range(len(swings) - 10):
        # Extract 11 alternating swings (enough for 5-wave + correction)
        segment = swings[i:i+11]
        types = [s[0] for s in segment]
        prices = [s[2] for s in segment]

        # Must alternate strictly
        if len(set(types[i] != types[i+1] for i in range(len(types)-1))) != 1:
            continue

        is_bullish = types[0] == "low"

        # For a 5-wave impulse:
        # Wave 1: start → peak1
        # Wave 2: peak1 → trough1 (retraces < 100% of wave 1)
        # Wave 3: trough1 → peak2 (extends beyond wave 1)
        # Wave 4: peak2 → trough2 (retraces < 100% of wave 3)
        # Wave 5: trough2 → peak3 (final leg)

        if is_bullish:
            w1 = prices[1] - prices[0]   # up
            w2 = prices[1] - prices[2]   # down
            w3 = prices[3] - prices[2]   # up
            w4 = prices[3] - prices[4]   # down
            w5 = prices[5] - prices[4]   # up
        else:
            w1 = prices[0] - prices[1]   # down
            w2 = prices[2] - prices[1]   # up
            w3 = prices[2] - prices[3]   # down
            w4 = prices[4] - prices[3]   # up
            w5 = prices[4] - prices[5]   # down

        # Rules:
        # Wave 2 must not retrace more than 100% of Wave 1
        # Wave 3 must be the longest (not shortest)
        # Wave 4 must not overlap Wave 1's peak/trough
        if w1 <= 0 or w2 <= 0 or w3 <= 0 or w4 <= 0 or w5 <= 0:
            continue
        if w2 > w1 * 1.0:  # Wave 2 retraced too much
            continue
        if w3 < w1 * 0.9:  # Wave 3 should be >= Wave 1
            continue
        if w4 > w3 * 0.8:  # Wave 4 shouldn't retrace too deep
            continue

        # Check non-overlap: Wave 4 must not enter Wave 1's price territory
        if is_bullish:
            if prices[4] <= prices[1]:  # Wave 4 low <= Wave 1 high (overlap)
                continue
        else:
            if prices[4] >= prices[1]:  # Wave 4 high >= Wave 1 low
                continue

        # Wave 5 confirmation (has the final move occurred?)
        w5_forming = is_bullish and current_price < prices[5]  # hasn't reached w5 peak
        w5_forming = w5_forming or (not is_bullish and current_price > prices[5])

        if is_bullish:
            wave_5_target = prices[4] + w3 * 0.382  # minimum wave 5 target
        else:
            wave_5_target = prices[4] - w3 * 0.382

        # Calculate Fibonacci extensions
        w3_ext = round(w3 / w1, 2) if w1 > 0 else 0
        w5_proj = round(abs(wave_5_target - prices[4]) / w1, 2) if w1 > 0 else 0

        waves.append({
            "type": "impulse" if is_bullish else "bearish_impulse",
            "direction": "BULLISH" if is_bullish else "BEARISH",
            "status": "forming" if w5_forming else "completed",
            "price_levels": {
                "wave_1": round(float(prices[0]), 5) if is_bullish else round(float(prices[0]), 5),
                "wave_2": round(float(prices[2]), 5),
                "wave_3": round(float(prices[3]), 5),
                "wave_4": round(float(prices[4]), 5),
                "wave_5_target": round(float(wave_5_target), 5),
            },
            "fib_stats": {
                "w3_extension": w3_ext,
                "w5_projection": w5_proj,
                "w2_retrace": round(w2 / w1 * 100, 1) if w1 > 0 else 0,
                "w4_retrace": round(w4 / w3 * 100, 1) if w3 > 0 else 0,
            },
            "current_price_progress": round(float(abs(current_price - prices[0]) / max(abs(w1), 0.0001)), 2),
        })

    # De-duplicate
    unique_waves = []
    seen = set()
    for w in waves:
        key = f"{w['type']}_{round(w['price_levels']['wave_3'], 1)}"
        if key not in seen:
            seen.add(key)
            unique_waves.append(w)

    return {
        "current_price": round(float(current_price), 5),
        "waves": unique_waves[:3],
        "total_impulses": len(unique_waves),
        "message": "Elliott Wave analysis complete" if unique_waves else "No clear 5-wave patterns detected",
    }
