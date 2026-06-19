"""
Support & Resistance Analysis
Detects key S/R levels using clustering, trendlines, and swing point analysis.
"""
import numpy as np
import pandas as pd

def find_levels(ohlc: pd.DataFrame, num_levels: int = 6) -> dict:
    """
    Find support and resistance levels using multiple methods.
    """
    df = ohlc.copy()
    highs = df['high'].values
    lows = df['low'].values
    closes = df['close'].values
    n = len(df)
    
    if n < 30:
        return {"error": "Need at least 30 bars"}
    
    # -- Method 1: Swing Point Clustering --
    # Find swing highs and lows
    swing_highs = []
    swing_lows = []
    for i in range(3, n - 3):
        if highs[i] == max(highs[i-3:i+4]):
            swing_highs.append(highs[i])
        if lows[i] == min(lows[i-3:i+4]):
            swing_lows.append(lows[i])
    
    # Cluster nearby levels using mean shift-like approach
    def cluster_levels(values: list, threshold_pct: float = 0.003) -> list:
        if not values:
            return []
        values = sorted(values)
        clusters = []
        current_cluster = [values[0]]
        
        for v in values[1:]:
            avg = np.mean(current_cluster)
            if abs(v - avg) / avg <= threshold_pct:
                current_cluster.append(v)
            else:
                clusters.append(round(float(np.mean(current_cluster)), 5))
                current_cluster = [v]
        clusters.append(round(float(np.mean(current_cluster)), 5))
        return clusters
    
    resistance_clusters = cluster_levels(swing_highs)
    support_clusters = cluster_levels(swing_lows)
    
    # Filter by proximity to current price
    current_price = closes[-1]
    price_range = max(highs[-50:]) - min(lows[-50:]) if n >= 50 else max(highs) - min(lows)
    
    # Only keep levels within 2x the recent range
    nearby_resistance = [r for r in resistance_clusters 
                         if current_price < r < current_price + price_range * 2]
    nearby_support = [s for s in support_clusters 
                      if current_price - price_range * 2 < s < current_price]
    
    # -- Method 2: Pivot Points --
    pivot_high = max(highs[-20:])
    pivot_low = min(lows[-20:])
    pivot_close = closes[-1]
    pivot_range = pivot_high - pivot_low
    if pivot_range > 0:
        pp = (pivot_high + pivot_low + pivot_close) / 3
        r1 = 2 * pp - pivot_low
        r2 = pp + pivot_range
        s1 = 2 * pp - pivot_high
        s2 = pp - pivot_range
    else:
        pp = r1 = r2 = s1 = s2 = current_price
    
    # -- Method 3: Volume-weighted levels (if volume available) --
    volume_levels = []
    if 'volume' in df.columns:
        volumes = df['volume'].values
        # Find high-volume nodes (significant trading areas)
        price_bins = np.linspace(min(lows), max(highs), 30)
        vol_by_price = np.zeros(30)
        for i in range(n):
            bin_idx = np.searchsorted(price_bins, closes[i]) - 1
            if 0 <= bin_idx < 30:
                vol_by_price[bin_idx] += volumes[i]
        
        # Find peaks in volume profile
        vol_smooth = np.convolve(vol_by_price, np.ones(3)/3, mode='same')
        vol_peaks = []
        for i in range(2, 28):
            if vol_smooth[i] > vol_smooth[i-1] and vol_smooth[i] > vol_smooth[i+1] and vol_smooth[i] > np.mean(vol_smooth) * 1.5:
                vol_peaks.append(round(float(price_bins[i]), 5))
        
        # Classify as support or resistance based on position
        for level in vol_peaks:
            if level < current_price:
                volume_levels.append({"level": level, "type": "support", "source": "high_volume"})
            else:
                volume_levels.append({"level": level, "type": "resistance", "source": "high_volume"})
    
    # -- Build Result --
    result_resistance = []
    result_support = []
    
    # Top 3 resistance from clustering
    for r in nearby_resistance[-3:]:
        if not any(abs(r - x["level"]) / x["level"] < 0.002 for x in result_resistance):
            result_resistance.append({
                "level": r, 
                "type": "resistance", 
                "source": "swing_cluster",
                "strength": "strong" if r in [nearby_resistance[-1]] else "medium"
            })
    
    # Top 3 support from clustering
    for s in nearby_support[:3]:
        if not any(abs(s - x["level"]) / x["level"] < 0.002 for x in result_support):
            result_support.append({
                "level": s, 
                "type": "support", 
                "source": "swing_cluster",
                "strength": "strong" if s in [nearby_support[0]] else "medium"
            })
    
    # Add pivot levels
    if not any(abs(r1 - x["level"]) / x["level"] < 0.002 for x in result_resistance):
        result_resistance.append({"level": round(r1, 5), "type": "resistance", "source": "pivot_r1", "strength": "medium"})
    if not any(abs(r2 - x["level"]) / x["level"] < 0.002 for x in result_resistance):
        result_resistance.append({"level": round(r2, 5), "type": "resistance", "source": "pivot_r2", "strength": "weak"})
    if not any(abs(s1 - x["level"]) / x["level"] < 0.002 for x in result_support):
        result_support.append({"level": round(s1, 5), "type": "support", "source": "pivot_s1", "strength": "medium"})
    if not any(abs(s2 - x["level"]) / x["level"] < 0.002 for x in result_support):
        result_support.append({"level": round(s2, 5), "type": "support", "source": "pivot_s2", "strength": "weak"})
    
    # Add volume levels
    result_resistance.extend([v for v in volume_levels if v["type"] == "resistance"])
    result_support.extend([v for v in volume_levels if v["type"] == "support"])
    
    # Sort by proximity
    result_resistance = sorted(result_resistance, key=lambda x: x["level"])
    result_support = sorted(result_support, key=lambda x: x["level"], reverse=True)
    
    # Limit to nearest levels
    result_resistance = result_resistance[:num_levels]
    result_support = result_support[:num_levels]
    
    # -- Trendline detection --
    # Simple trendline: connect swing lows in uptrend, swing highs in downtrend
    trendlines = []
    if len(swing_lows) >= 3:
        # Uptrend line: connect lowest swing lows
        recent_lows = swing_lows[-5:]
        if len(recent_lows) >= 3:
            slope = (recent_lows[-1] - recent_lows[0]) / max(len(recent_lows), 1)
            if slope > 0:
                trendlines.append({
                    "type": "uptrend",
                    "slope": round(float(slope), 5),
                    "current_value": round(float(recent_lows[-1] + slope), 5),
                    "strength": "medium"
                })
    
    if len(swing_highs) >= 3:
        recent_highs = swing_highs[-5:]
        if len(recent_highs) >= 3:
            slope = (recent_highs[-1] - recent_highs[0]) / max(len(recent_highs), 1)
            if slope < 0:
                trendlines.append({
                    "type": "downtrend",
                    "slope": round(float(slope), 5),
                    "current_value": round(float(recent_highs[-1] + slope), 5),
                    "strength": "medium"
                })
    
    return {
        "current_price": round(float(current_price), 5),
        "levels": {
            "resistance": result_resistance[:3],
            "support": result_support[:3],
        },
        "pivot": {
            "pp": round(float(pp), 5),
            "r1": round(float(r1), 5),
            "r2": round(float(r2), 5),
            "s1": round(float(s1), 5),
            "s2": round(float(s2), 5),
        },
        "trendlines": trendlines,
        "nearest_resistance": result_resistance[0]["level"] if result_resistance else None,
        "nearest_support": result_support[0]["level"] if result_support else None,
    }
