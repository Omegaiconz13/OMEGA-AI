"""
Omega AI Sub-Agent System — Multi-agent orchestration for trading.

Adapted from the WyckoffTradingAgent sub-agent architecture and powered by
Freebuff/DeepSeek for intelligent trading decisions.

Three specialized agents:
  1. Omega Research — Collects market data (SMC, Wyckoff, Volume Profile, etc.)
  2. Omega Analysis — Cross-references all data into confluent signals
  3. Omega Trader — Makes entry/exit decisions with proper risk management
"""

from omega_agents.agents import (
    OMEGA_RESEARCH_AGENT,
    OMEGA_ANALYSIS_AGENT,
    OMEGA_TRADER_AGENT,
    SubAgent,
    run_sub_agent,
    delegate_to_research,
    delegate_to_analysis,
    delegate_to_trader,
)

__all__ = [
    "OMEGA_RESEARCH_AGENT",
    "OMEGA_ANALYSIS_AGENT",
    "OMEGA_TRADER_AGENT",
    "SubAgent",
    "run_sub_agent",
    "delegate_to_research",
    "delegate_to_analysis",
    "delegate_to_trader",
]
