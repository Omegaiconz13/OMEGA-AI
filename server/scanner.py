"""
Market Scanner Service
"""
def scan_top_gainers(exchange="NASDAQ", limit=10):
    try:
        from tradingview_screener import stock
        scanner = stock.Screener()
        data = scanner.get_movers(market=exchange, type='stocks')[:limit]
        results = []
        for item in data:
            results.append({
                "symbol": item.get("ticker", ""),
                "name": item.get("name", ""),
                "price": item.get("close", 0),
                "change": item.get("change", 0),
                "volume": item.get("volume", 0),
            })
        return results
    except Exception as e:
        return {"error": f"Scanner failed: {e}"}

def scan_top_losers(exchange="NASDAQ", limit=10):
    try:
        from tradingview_screener import stock
        scanner = stock.Screener()
        data = scanner.get_movers(market=exchange, type='stocks', direction='losers')[:limit]
        results = []
        for item in data:
            results.append({
                "symbol": item.get("ticker", ""),
                "name": item.get("name", ""),
                "price": item.get("close", 0),
                "change": item.get("change", 0),
                "volume": item.get("volume", 0),
            })
        return results
    except Exception as e:
        return {"error": f"Scanner failed: {e}"}

def scan_bollinger_squeeze(exchange="NASDAQ", limit=10):
    try:
        from tradingview_screener import Query, col
        q = Query().select("name", "close", "BB.lower", "BB.upper", "BB.middle", "volume").where(
            (col("BB.upper") - col("BB.lower")) / col("BB.middle") < 0.05
        )
        data = q.get_scanner_data()[:limit]
        results = []
        for item in data:
            bb_w = ((item.get("BB.upper",0)-item.get("BB.lower",0))/item.get("BB.middle",1)*100) if item.get("BB.middle") else 0
            results.append({"symbol":item.get("ticker",""),"name":item.get("name",""),"price":item.get("close",0),"bb_width_pct":round(bb_w,2),"volume":item.get("volume",0)})
        return sorted(results, key=lambda x: x["bb_width_pct"])[:limit]
    except Exception as e:
        return {"error": f"Bollinger scan failed: {e}"}

def scan_crypto_movers(limit=10):
    try:
        from tradingview_screener import crypto
        scanner = crypto.Screener()
        data = scanner.get_movers(limit=limit)
        results = []
        for item in data:
            results.append({"symbol":item.get("ticker",""),"exchange":item.get("exchange",""),"price":item.get("close",0),"change_24h":item.get("change",0),"volume":item.get("volume",0)})
        return results
    except Exception as e:
        return {"error": f"Crypto scan failed: {e}"}

def scan_volume_breakout(exchange="NASDAQ", limit=10):
    try:
        from tradingview_screener import Query, col
        q = Query().select("name","close","change","volume","Volume SMA").where(
            col("volume") > col("Volume SMA") * 2
        ).order_by("volume", descending=True)
        data = q.get_scanner_data()[:limit]
        results = []
        for item in data:
            results.append({"symbol":item.get("ticker",""),"name":item.get("name",""),"price":item.get("close",0),"change_pct":item.get("change",0),"volume":item.get("volume",0)})
        return results
    except Exception as e:
        return {"error": f"Volume scan failed: {e}"}
