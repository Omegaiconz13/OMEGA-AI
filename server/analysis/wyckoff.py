"""
Wyckoff Method Analysis
Detects Wyckoff phases: Accumulation, Markup, Distribution, Markdown
Uses volume-price analysis to identify institutional buying/selling.
"""
import numpy as np
import pandas as pd

def analyze_phases(ohlc: pd.DataFrame) -> dict:
    """
    Analyze Wyckoff phases from OHLC data.
    
    Returns detected phase, key levels, and supporting evidence.
    """
    df = ohlc.copy()
    closes = df['close'].values
    highs = df['high'].values
    lows = df['low'].values
    volumes = df['volume'].values if 'volume' in df.columns else np.ones(len(df))
    
    n = len(df)
    if n < 50:
        return {"error": "Need at least 50 bars for Wyckoff analysis"}
    
    # -- Price action analysis --
    # Find swing highs/lows
    swing_highs = []
    swing_lows = []
    for i in range(5, n - 5):
        if highs[i] == max(highs[i-5:i+6]):
            swing_highs.append((i, highs[i]))
        if lows[i] == min(lows[i-5:i+6]):
            swing_lows.append((i, lows[i]))
    
    if len(swing_highs) < 3 or len(swing_lows) < 3:
        return {"error": "Not enough swing points detected"}
    
    # -- Volume analysis --
    avg_volume = np.mean(volumes)
    volume_ratio = volumes / avg_volume
    
    # Volume spread analysis: wide spread + high volume = institutional activity
    ranges = highs - lows
    avg_range = np.mean(ranges)
    
    # Wide spread bars (>= 1.5x avg)
    wide_spread = ranges >= avg_range * 1.5
    
    # Volume climax: very high volume with wide spread
    climax_bars = (volume_ratio > 2.0) & wide_spread
    
    # -- Effort vs Result --
    # Up bars with increasing volume = buying effort
    # Down bars with decreasing volume = selling exhaustion
    up_bars = closes > np.roll(closes, 1)
    down_bars = closes < np.roll(closes, 1)
    up_bars[0] = False
    down_bars[0] = False
    
    up_volume_trend = []
    down_volume_trend = []
    for i in range(10, n):
        recent_up_vol = np.mean(volumes[i-10:i][up_bars[i-10:i]]) if np.any(up_bars[i-10:i]) else 0
        recent_down_vol = np.mean(volumes[i-10:i][down_bars[i-10:i]]) if np.any(down_bars[i-10:i]) else 0
        up_volume_trend.append(recent_up_vol)
        down_volume_trend.append(recent_down_vol)
    
    up_volume_trend = np.array(up_volume_trend)
    down_volume_trend = np.array(down_volume_trend)
    
    # -- Detect Springs (false breakdowns) --
    springs = []
    for i in range(len(swing_lows) - 1):
        idx, low = swing_lows[i]
        next_idx, next_low = swing_lows[i + 1]
        # Spring: price breaks below previous low but closes back above
        if idx > 0 and idx < n - 1:
            if lows[idx] < lows[idx - 1] and closes[idx] > lows[idx - 1]:
                springs.append((idx, lows[idx]))
    
    # -- Detect Upthrusts (false breakouts) --
    upthrusts = []
    for i in range(len(swing_highs) - 1):
        idx, high = swing_highs[i]
        if idx > 0 and idx < n - 1:
            if highs[idx] > highs[idx - 1] and closes[idx] < highs[idx - 1]:
                upthrusts.append((idx, highs[idx]))
    
    # -- Determine current phase --
    # Look at last 20 bars for phase detection
    recent = df.iloc[-20:]
    recent_high = recent['high'].max()
    recent_low = recent['low'].min()
    recent_close = recent['close'].iloc[-1]
    mid_price = (recent_high + recent_low) / 2
    
    # Check for accumulation signals
    accumulation_signals = 0
    if len(springs) > 0:
        accumulation_signals += 1
    # Volume decreasing during declines (selling climax)
    recent_down_vol = np.mean(down_volume_trend[-10:]) if len(down_volume_trend) >= 10 else 0
    earlier_down_vol = np.mean(down_volume_trend[-20:-10]) if len(down_volume_trend) >= 20 else 0
    if earlier_down_vol > 0 and recent_down_vol < earlier_down_vol * 0.7:
        accumulation_signals += 1
    # Wide spread up bars on increasing volume (Sign of Strength)
    recent_climax = np.sum(climax_bars[-20:] & up_bars[-20:])
    if recent_climax >= 2:
        accumulation_signals += 1
    
    # Check for distribution signals
    distribution_signals = 0
    if len(upthrusts) > 0:
        distribution_signals += 1
    # Volume increasing on rallies but price not making progress
    recent_up_vol = np.mean(up_volume_trend[-10:]) if len(up_volume_trend) >= 10 else 0
    earlier_up_vol = np.mean(up_volume_trend[-20:-10]) if len(up_volume_trend) >= 20 else 0
    if earlier_up_vol > 0 and recent_up_vol > earlier_up_vol * 1.3:
        distribution_signals += 1
    # Wide spread down bars on increasing volume (Sign of Weakness)
    recent_weakness = np.sum(climax_bars[-20:] & down_bars[-20:])
    if recent_weakness >= 2:
        distribution_signals += 1
    
    # Trend direction
    short_ma = np.mean(closes[-10:])
    long_ma = np.mean(closes[-40:]) if n >= 40 else np.mean(closes[:10])
    uptrend = short_ma > long_ma
    
    # Price position relative to range
    recent_range = recent_high - recent_low
    in_upper_half = recent_close > mid_price
    in_lower_half = recent_close < mid_price
    
    # Determine phase
    n_bars_since_last_spring = (n - springs[-1][0]) if springs else 999
    n_bars_since_last_upthrust = (n - upthrusts[-1][0]) if upthrusts else 999
    
    if accumulation_signals >= 2 and uptrend and n_bars_since_last_spring < 30:
        phase = "Markup (after Accumulation)"
        bias = "BULLISH"
    elif accumulation_signals >= 1 and not uptrend and in_lower_half:
        phase = "Accumulation"
        bias = "BULLISH (accumulating)"
    elif distribution_signals >= 2 and not uptrend and n_bars_since_last_upthrust < 30:
        phase = "Markdown (after Distribution)"
        bias = "BEARISH"
    elif distribution_signals >= 1 and uptrend and in_upper_half:
        phase = "Distribution"
        bias = "BEARISH (distributing)"
    elif uptrend:
        phase = "Markup"
        bias = "BULLISH"
    elif not uptrend:
        phase = "Markdown"
        bias = "BEARISH"
    else:
        phase = "Ranging / Indeterminate"
        bias = "NEUTRAL"
    
    # Key levels
    support_levels = sorted([l for _, l in swing_lows[-5:]])
    resistance_levels = sorted([h for _, h in swing_highs[-5:]])
    
    return {
        "phase": phase,
        "bias": bias,
        "current_price": round(float(closes[-1]), 5),
        "signals": {
            "accumulation_signals": accumulation_signals,
            "distribution_signals": distribution_signals,
            "springs_detected": len(springs),
            "upthrusts_detected": len(upthrusts),
            "sign_of_strength": int(np.sum(climax_bars[-20:] & up_bars[-20:])),
            "sign_of_weakness": int(np.sum(climax_bars[-20:] & down_bars[-20:])),
        },
        "levels": {
            "support": [round(float(x), 5) for x in support_levels[-3:]],
            "resistance": [round(float(x), 5) for x in resistance_levels[-3:]],
        },
        "trend": {
            "uptrend": bool(uptrend),
            "short_ma": round(float(short_ma), 5),
            "long_ma": round(float(long_ma), 5),
        }
    }
