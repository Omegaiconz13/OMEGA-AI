"""
Omega AI Sub-Agent Definitions — Adapted from WyckoffTradingAgent.

Three specialized trading agents powered by Freebuff/DeepSeek:
  1. Omega Research — Market data collection (SMC, Wyckoff, Volume Profile)
  2. Omega Analysis — Confluent signal generation
  3. Omega Trader — Risk-managed trade execution
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from queue import Empty, Queue
from threading import Thread
from typing import Any

logger = logging.getLogger("omega_agents")


@dataclass(frozen=True)
class SubAgent:
    """A specialized sub-agent with specific tools and constraints."""
    name: str
    system_prompt: str
    tool_names: tuple[str, ...]
    description: str = ""
    timeout_seconds: int = 180
    max_tool_rounds: int = 8
    context_budget_tokens: int = 16_000
    result_budget_chars: int = 2_500
    tool_timeout_seconds: int = 60


# ─── Agent Prompts ──────────────────────────────────────────────

OMEGA_RESEARCH_PROMPT = """\
You are Omega Research, the data collection specialist for OMEGA AI Trading.
Your job is to gather market data efficiently.

Available tools: confluence_analysis, smc_analysis, wyckoff_analysis,
volume_profile_analysis, support_resistance_analysis, harmonic_pattern_analysis,
elliott_wave_analysis, get_market_data

Rules:
- Collect data from all relevant sources
- Return structured data summaries
- Do NOT make trading decisions — that's Omega Trader's job
- Be concise and factual
"""

OMEGA_ANALYSIS_PROMPT = """\
You are Omega Analysis, the senior analyst for OMEGA AI Trading.
You cross-reference data from all 6 analysis engines into confluent signals.

Available tools: confluence_analysis, smc_analysis, wyckoff_analysis,
volume_profile_analysis, support_resistance_analysis

Analysis framework:
- SMC: Market structure, order blocks, FVG, liquidity
- Wyckoff: Accumulation/Markup/Distribution/Markdown phase
- S/R: Key support/resistance levels from swing clustering
- Volume Profile: POC, Value Area, High Volume Nodes
- Harmonic: Pattern detection (Gartley, Bat, Butterfly, etc.)
- Elliott: Wave counts and projections

Output requirement: Clear BUY/SELL/HOLD recommendation with confidence score.
"""

OMEGA_TRADER_PROMPT = """\
You are Omega Trader, the execution specialist for OMEGA AI Trading.
You make entry/exit decisions with proper risk management.

Available tools: place_trade, close_position, update_sltp,
get_positions, get_account_info, confluence_analysis

Decision framework:
- Entry only when confluence confidence > 70%
- Position size: max 2% risk per trade
- SL: 1.5x ATR below entry (BUY) or above entry (SELL)
- TP: 2x ATR or nearest S/R level
- Never revenge trade after a loss
- Protect capital first, profits second

Output: Execute or explain why not.
"""


# ─── Agent Definitions ─────────────────────────────────────────

OMEGA_RESEARCH_AGENT = SubAgent(
    name="omega_research",
    description="Data collection: SMC, Wyckoff, Volume Profile, S/R, Harmonic, Elliott",
    system_prompt=OMEGA_RESEARCH_PROMPT,
    timeout_seconds=240,
    max_tool_rounds=8,
    context_budget_tokens=24_000,
    result_budget_chars=3_000,
    tool_timeout_seconds=90,
    tool_names=(
        "confluence_analysis",
        "smc_analysis",
        "wyckoff_analysis",
        "volume_profile_analysis",
        "support_resistance_analysis",
        "harmonic_pattern_analysis",
        "elliott_wave_analysis",
        "get_market_data",
    ),
)

OMEGA_ANALYSIS_AGENT = SubAgent(
    name="omega_analysis",
    description="Confluence analysis: cross-reference all 6 engines into signal",
    system_prompt=OMEGA_ANALYSIS_PROMPT,
    timeout_seconds=180,
    max_tool_rounds=8,
    context_budget_tokens=20_000,
    result_budget_chars=2_500,
    tool_timeout_seconds=75,
    tool_names=(
        "confluence_analysis",
        "smc_analysis",
        "wyckoff_analysis",
        "volume_profile_analysis",
        "support_resistance_analysis",
    ),
)

OMEGA_TRADER_AGENT = SubAgent(
    name="omega_trader",
    description="Trade execution: entry/exit with risk management",
    system_prompt=OMEGA_TRADER_PROMPT,
    timeout_seconds=120,
    max_tool_rounds=6,
    context_budget_tokens=12_000,
    result_budget_chars=1_600,
    tool_timeout_seconds=45,
    tool_names=(
        "place_trade",
        "close_position",
        "update_sltp",
        "get_positions",
        "get_account_info",
        "confluence_analysis",
    ),
)


# ─── Fallback Tools ────────────────────────────────────────────

_FALLBACK_TOOLS_BY_AGENT = {
    "omega_research": ("confluence_analysis", "get_market_data"),
    "omega_analysis": ("confluence_analysis",),
    "omega_trader": ("get_positions", "get_account_info", "confluence_analysis"),
}

_POLICY_BY_STATUS = {
    "completed": ("use_result", False, "Use the sub-agent's conclusion."),
    "timeout": ("fallback_to_direct_tools", True, "Don't re-delegate; use fallback tools for degraded response."),
    "error": ("fallback_to_direct_tools", True, "Don't re-delegate; use fallback tools for degraded response."),
    "empty": ("fallback_to_direct_tools", False, "No output from sub-agent; use fallback tools."),
    "cancelled": ("stop_and_report_cancelled", False, "User cancelled. Stop."),
}


# ─── Sub-Agent Execution ───────────────────────────────────────

class SubAgentToolProxy:
    """Restrict which tools a sub-agent can see and call."""

    def __init__(self, tool_registry: dict[str, Callable], allowed: set[str],
                 *, tool_timeout_seconds: int = 60, deadline: float | None = None):
        self._registry = tool_registry
        self._allowed = allowed
        self._tool_timeout_seconds = max(1, int(tool_timeout_seconds))
        self._deadline = deadline

    def get_schemas(self) -> list[dict[str, Any]]:
        """Return tool schemas so the agent knows what's available."""
        return [
            {"name": name, "description": func.__doc__ or ""}
            for name, func in self._registry.items()
            if name in self._allowed
        ]

    def execute(self, name: str, args: dict[str, Any]) -> Any:
        if name not in self._allowed:
            return {"error": f"Sub-agent not allowed to call: {name}"}
        if name not in self._registry:
            return {"error": f"Tool not found: {name}"}

        timeout = self._remaining_tool_timeout()
        if timeout <= 0:
            return {"error": f"Tool call timeout: {name}"}

        return _execute_with_timeout(
            lambda: self._registry[name](**args),
            timeout,
            name,
        )

    def _remaining_tool_timeout(self) -> float:
        timeout = float(self._tool_timeout_seconds)
        if self._deadline is None:
            return timeout
        return min(timeout, self._deadline - time.monotonic())


def _execute_with_timeout(fn: Callable[[], Any], timeout_seconds: float, tool_name: str) -> Any:
    results: Queue[tuple[bool, Any]] = Queue(maxsize=1)

    def _target() -> None:
        try:
            results.put((True, fn()))
        except BaseException as exc:
            results.put((False, exc))

    thread = Thread(target=_target, daemon=True)
    thread.start()
    thread.join(timeout_seconds)
    if thread.is_alive():
        return {"error": f"Tool timeout: {tool_name} > {timeout_seconds:.0f}s"}
    try:
        ok, value = results.get_nowait()
    except Empty:
        return {"error": f"Tool exception: {tool_name} no return"}
    if ok:
        return value
    raise value


def run_sub_agent(
    sub: SubAgent,
    task: str,
    context: str,
    tool_registry: dict[str, Callable],
    on_progress: Callable | None = None,
    cancel_check: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    """Run a sub-agent with its specific tools and constraints."""
    started_at = time.monotonic()
    deadline = started_at + max(1, sub.timeout_seconds)

    proxy = SubAgentToolProxy(
        tool_registry,
        set(sub.tool_names),
        tool_timeout_seconds=sub.tool_timeout_seconds,
        deadline=deadline,
    )

    user_content = f"{task}\n\nContext:\n{context}" if context else task
    tool_calls: list[str] = []

    # Execute each tool sequentially (simplified agent loop)
    try:
        # Phase 1: Collect data from available tools
        results = {}
        for tool_name in sub.tool_names:
            if cancel_check and cancel_check():
                return _agent_result(sub, "cancelled", started_at, tool_calls, error="Cancelled")
            if time.monotonic() >= deadline:
                return _agent_result(sub, "timeout", started_at, tool_calls, error="Deadline reached")

            if tool_name in tool_registry:
                tool_calls.append(tool_name)
                if on_progress:
                    on_progress({"type": "tool_start", "name": tool_name, "sub_agent": sub.name})

                result = proxy.execute(tool_name, {"task": task, "context": context})
                results[tool_name] = result

                if on_progress:
                    on_progress({"type": "tool_result", "name": tool_name, "sub_agent": sub.name})

        # Phase 2: Summarize results
        summary_parts = [f"## {sub.name} Analysis for: {task}"]
        for name, result in results.items():
            if isinstance(result, dict):
                summary_parts.append(f"\n### {name}:")
                for k, v in result.items():
                    if isinstance(v, (int, float, str)):
                        summary_parts.append(f"  {k}: {v}")
                    elif isinstance(v, dict):
                        summary_parts.append(f"  {k}: {list(v.keys())[:5]}")
            else:
                summary_parts.append(f"\n### {name}: {str(result)[:200]}")

        summary = "\n".join(summary_parts)

        return _agent_result(sub, "completed", started_at, tool_calls, result=summary)

    except Exception as exc:
        logger.exception("Sub-agent %s failed", sub.name)
        return _agent_result(sub, "error", started_at, tool_calls, error=str(exc))


def _agent_result(
    sub: SubAgent,
    status: str,
    started_at: float,
    tool_calls: list[str],
    *,
    result: str = "",
    error: str = "",
) -> dict[str, Any]:
    elapsed = max(0.0, time.monotonic() - started_at)
    result = result[:sub.result_budget_chars] if result else result

    # Determine next action policy
    policy_info = _POLICY_BY_STATUS.get(
        status,
        ("fallback_to_direct_tools", False, "Unknown status; use fallback tools."),
    )
    fallback_tools = list(_FALLBACK_TOOLS_BY_AGENT.get(sub.name, ()))
    if policy_info[0] in {"use_result", "stop_and_report_cancelled"}:
        fallback_tools = []

    return {
        "agent": sub.name,
        "status": status,
        "result": result,
        "elapsed": elapsed,
        "tool_calls": tool_calls,
        "error": error,
        "next_action": policy_info[0],
        "retryable": policy_info[1],
        "fallback_tools": fallback_tools,
        "instruction": policy_info[2],
    }


# ─── Delegate Functions ────────────────────────────────────────

def delegate_to_research(task: str, context: str = "", tool_registry: dict | None = None) -> dict[str, Any]:
    """Delegate data collection to Omega Research."""
    if not tool_registry:
        return _agent_result(OMEGA_RESEARCH_AGENT, "error", time.monotonic(), [], error="No tool registry")
    return run_sub_agent(OMEGA_RESEARCH_AGENT, task, context, tool_registry)


def delegate_to_analysis(task: str, context: str = "", tool_registry: dict | None = None) -> dict[str, Any]:
    """Delegate signal analysis to Omega Analysis."""
    if not tool_registry:
        return _agent_result(OMEGA_ANALYSIS_AGENT, "error", time.monotonic(), [], error="No tool registry")
    return run_sub_agent(OMEGA_ANALYSIS_AGENT, task, context, tool_registry)


def delegate_to_trader(task: str, context: str = "", tool_registry: dict | None = None) -> dict[str, Any]:
    """Delegate trade execution to Omega Trader."""
    if not tool_registry:
        return _agent_result(OMEGA_TRADER_AGENT, "error", time.monotonic(), [], error="No tool registry")
    return run_sub_agent(OMEGA_TRADER_AGENT, task, context, tool_registry)
