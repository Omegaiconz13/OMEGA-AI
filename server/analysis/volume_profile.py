"""
Volume Profile Analysis
Detects Point of Control (POC), Value Area High/Low, and High Volume Nodes.
Uses py-market-profile when available, with a fallback implementation.
"""
import numpy as np
import pandas as pd

# Try to use the installed package
try:
    from market_profile import MarketProfile
    HAS_MARKET_PROFILE = True
except ImportError:
    HAS_MARKET_PROFILE = False


def analyze(ohlc: pd.DataFrame) -> dict:
    """
    Analyze Volume Profile from OHLC data.
    
    Returns POC, VAH, VAL, and volume distribution.
    """
    df = ohlc.copy()
    highs = df['high'].values
    lows = df['low'].values
    closes = df['close'].values

    if 'volume' not in df.columns or df['volume'].sum() == 0:
        # Volume data not available — return price-only analysis
        return _fallback_analysis(highs, lows, closes)

    volumes = df['volume'].values
    n = len(df)

    if n < 10:
        return {"error": "Need at least 10 bars"}

    # Use installed package if available
    if HAS_MARKET_PROFILE:
        try:
            mp = MarketProfile(df, tick_size=None)
            profile = mp.compute_profile()

            poc = profile.get('poc', None)
            vah = profile.get('vah', None)
            val = profile.get('val', None)

            return {
                "method": "py-market-profile",
                "point_of_control": round(float(poc), 5) if poc is not None and not pd.isna(poc) else None,
                "value_area_high": round(float(vah), 5) if vah is not None and not pd.isna(vah) else None,
                "value_area_low": round(float(val), 5) if val is not None and not pd.isna(val) else None,
                "current_price": round(float(closes[-1]), 5),
            }
        except Exception as e:
            pass  # Fall through to manual calculation

    return _manual_volume_profile(highs, lows, closes, volumes)


def _fallback_analysis(highs, lows, closes) -> dict:
    """Basic price distribution when volume is missing."""
    n = len(highs)
    price_min = min(lows[-50:]) if n >= 50 else min(lows)
    price_max = max(highs[-50:]) if n >= 50 else max(highs)
    price_range = price_max - price_min

    if price_range == 0:
        return {"error": "Price range is zero"}

    return {
        "method": "price_only",
        "point_of_control": round(float((price_max + price_min) / 2), 5),
        "value_area_high": round(float(price_max), 5),
        "value_area_low": round(float(price_min), 5),
        "current_price": round(float(closes[-1]), 5),
        "note": "Volume data not available — price range estimate shown"
    }


def _manual_volume_profile(highs: np.ndarray, lows: np.ndarray, 
                           closes: np.ndarray, volumes: np.ndarray) -> dict:
    """Manual Volume Profile calculation."""
    n = len(highs)
    current_price = closes[-1]
    price_range = max(highs) - min(lows)

    if price_range == 0:
        return {"error": "Price range is zero"}

    # Create price buckets
    num_buckets = 30
    bucket_edges = np.linspace(min(lows), max(highs), num_buckets + 1)
    bucket_centers = (bucket_edges[:-1] + bucket_edges[1:]) / 2

    # Distribute volume across buckets for each bar
    vol_by_price = np.zeros(num_buckets)
    for i in range(n):
        bar_high = highs[i]
        bar_low = lows[i]
        bar_vol = volumes[i]
        bar_range = bar_high - bar_low

        if bar_range == 0:
            continue

        # Find which buckets this bar spans
        for b in range(num_buckets):
            bucket_low = bucket_edges[b]
            bucket_high = bucket_edges[b + 1]

            # Calculate overlap
            overlap = max(0, min(bar_high, bucket_high) - max(bar_low, bucket_low))
            if overlap > 0:
                vol_by_price[b] += bar_vol * (overlap / bar_range)

    # Find Point of Control (highest volume bucket)
    poc_idx = np.argmax(vol_by_price)
    poc = bucket_centers[poc_idx]

    # Find Value Area (70% of total volume)
    total_vol = np.sum(vol_by_price)
    target_vol = total_vol * 0.70

    # Expand outward from POC
    sorted_by_vol = np.argsort(vol_by_price)[::-1]
    cum_vol = 0
    val_idx = poc_idx
    vah_idx = poc_idx

    # Include buckets in volume order until we reach 70%
    included = set()
    for idx in sorted_by_vol:
        if cum_vol >= target_vol:
            break
        included.add(idx)
        cum_vol += vol_by_price[idx]

    if included:
        val_idx = min(included)
        vah_idx = max(included)

    val = bucket_edges[val_idx] if val_idx < len(bucket_edges) else min(lows)
    vah = bucket_edges[vah_idx + 1] if vah_idx + 1 < len(bucket_edges) else max(highs)

    # Find high volume nodes (clusters)
    vol_smooth = np.convolve(vol_by_price, np.ones(3)/3, mode='same')
    mean_vol = np.mean(vol_smooth)
    std_vol = np.std(vol_smooth)

    high_vol_nodes = []
    for b in range(1, num_buckets - 1):
        if (vol_smooth[b] > vol_smooth[b-1] and 
            vol_smooth[b] > vol_smooth[b+1] and 
            vol_smooth[b] > mean_vol + std_vol):
            high_vol_nodes.append({
                "price": round(float(bucket_centers[b]), 5),
                "relative_volume": round(float(vol_smooth[b] / mean_vol), 2),
            })

    # Determine if price is in value area
    in_value_area = val <= current_price <= vah
    above_value = current_price > vah
    below_value = current_price < val

    return {
        "method": "manual",
        "point_of_control": round(float(poc), 5),
        "value_area_high": round(float(vah), 5),
        "value_area_low": round(float(val), 5),
        "current_price": round(float(current_price), 5),
        "price_position": "in_value" if in_value_area else "above_value" if above_value else "below_value",
        "value_area_width_pct": round((vah - val) / price_range * 100, 1),
        "high_volume_nodes": high_vol_nodes[:5],
        "total_volume_analyzed": int(total_vol),
    }
