"""
Freebuff Bridge Client — Python client for the Freebuff TypeScript bridge.

Omega AI calls this module to get DeepSeek-powered reasoning from Freebuff
via the running TypeScript bridge server on port 8766.

Usage:
    from freebuff_bridge_client import freebuff_analyze, freebuff_trade_decision
    
    # Quick analysis
    result = freebuff_quick_analyze("BTCUSDm", "Is this a good time to buy?")
    
    # Trade decision with confluence data
    result = freebuff_trade_decision("BTCUSDm", confluence_data)
"""

import json
import logging
import urllib.request
import urllib.error
from typing import Any, Optional

logger = logging.getLogger("freebuff_bridge")

BRIDGE_URL = "http://127.0.0.1:8766"

def _call_bridge(endpoint: str, payload: dict, timeout: int = 30) -> dict[str, Any]:
    """Call the Freebuff TypeScript bridge endpoint."""
    url = f"{BRIDGE_URL}{endpoint}"
    data = json.dumps(payload).encode("utf-8")
    
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as e:
        logger.warning("Freebuff bridge unavailable (%s): %s", endpoint, e)
        return {"success": False, "error": f"Bridge unavailable: {e.reason if hasattr(e, 'reason') else e}"}
    except Exception as e:
        logger.warning("Freebuff bridge error (%s): %s", endpoint, e)
        return {"success": False, "error": str(e)}


def freebuff_analyze(prompt: str, timeout: int = 120) -> dict[str, Any]:
    """Send a prompt to Freebuff/DeepSeek for analysis."""
    return _call_bridge("/analyze", {"prompt": prompt}, timeout=timeout)


def freebuff_trade_decision(symbol: str, confluence_data: Optional[dict] = None, timeout: int = 120) -> dict[str, Any]:
    """Get a structured trading decision from Freebuff."""
    return _call_bridge("/trade-decision", {
        "symbol": symbol,
        "confluence_data": confluence_data or {},
    }, timeout=timeout)


def freebuff_quick_analyze(symbol: str, question: str, timeout: int = 60) -> dict[str, Any]:
    """Quick market check via Freebuff."""
    return _call_bridge("/quick-analyze", {
        "symbol": symbol,
        "question": question,
    }, timeout=timeout)


def check_bridge_health() -> bool:
    """Check if the Freebuff bridge server is running."""
    try:
        with urllib.request.urlopen(f"{BRIDGE_URL}/health", timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("status") == "ok"
    except Exception:
        return False
