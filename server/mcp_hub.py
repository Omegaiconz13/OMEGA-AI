"""
MCP Integration Hub
Connects TradeHub to existing MCP servers (metatrader-mcp and tradingview-mcp)
as a client, discovering and exposing all their tools through the AI chat.
"""
import asyncio
import json
import logging
import os
import re
import sys
from contextlib import AsyncExitStack
from pathlib import Path
from typing import Any

# MCP SDK imports
try:
    from mcp.client.stdio import stdio_client, StdioServerParameters
    from mcp import ClientSession
    HAS_MCP = True
except ImportError:
    HAS_MCP = False

logger = logging.getLogger("mcp_hub")

# ─── MCP Server Configuration ───────────────────────────────────

# Find Python interpreter — try VIRTUAL_ENV, then PATH
_VENV_DIR = os.environ.get("VIRTUAL_ENV", "")
if _VENV_DIR:
    _PYTHON_CANDIDATE = str(Path(_VENV_DIR) / "Scripts" / "python.exe")
    if os.path.exists(_PYTHON_CANDIDATE):
        PYTHON_EXE = _PYTHON_CANDIDATE
    else:
        PYTHON_EXE = "python"
else:
    PYTHON_EXE = "python"

# MCP server directories — use PROJECT_ROOT + relative paths
_PROJECT_ROOT = Path(__file__).parent.parent
TRADINGVIEW_MCP_DIR = str(_PROJECT_ROOT / "mcp" / "tradingview-mcp")
METATRADER_MCP_DIR  = str(_PROJECT_ROOT / "mcp" / "metatrader-mcp-server")

RECONNECT_INTERVAL = 30  # seconds between reconnect attempts


def _sanitize_tool_name(server: str, tool: str) -> str:
    """Convert MCP tool to a safe Ollama function name (max 64 chars, [a-zA-Z0-9_-])."""
    s = re.sub(r"[^a-zA-Z0-9_-]", "_", server)
    t = re.sub(r"[^a-zA-Z0-9_-]", "_", tool)
    name = f"mcp__{s}__{t}"
    return name[:64]


class McpServerConnection:
    """Represents a connection to a single MCP server."""
    def __init__(self, name: str, tools: list[dict], session=None):
        self.name = name
        self.tools = tools
        self.session = session
        self.connected = session is not None


class McpHub:
    """Hub that connects to multiple MCP servers and aggregates their tools."""

    def __init__(self):
        self.servers: dict[str, McpServerConnection] = {}
        self._exit_stack = AsyncExitStack()
        self._lock = asyncio.Lock()
        self._reconnect_task: asyncio.Task | None = None

    # ─── Connection Helpers ─────────────────────────────────────

    async def _connect_server(self, name: str, params: "StdioServerParameters") -> McpServerConnection:
        """Generic: connect to any MCP server by its stdio params."""
        try:
            read, write = await self._exit_stack.enter_async_context(stdio_client(params))
            session = await self._exit_stack.enter_async_context(ClientSession(read, write))
            await session.initialize()

            tools_result = await session.list_tools()
            tools = []
            for tool in getattr(tools_result, "tools", []):
                tools.append({
                    "name": tool.name,
                    "description": tool.description or "",
                    "inputSchema": getattr(tool, "inputSchema", {}),
                })

            conn = McpServerConnection(name, tools, session)
            logger.info(f"Connected to {name}: {len(tools)} tools")
            return conn
        except Exception as e:
            logger.error(f"Failed to connect to {name}: {e}")
            return McpServerConnection(name, [], None)

    async def connect_metatrader(self) -> McpServerConnection:
        """Connect to metatrader-mcp-server via stdio."""
        if not HAS_MCP:
            return McpServerConnection("metatrader-mcp", [], None)

        # Credentials from env only — no hardcoded fallbacks
        login    = os.getenv("LOGIN")
        password = os.getenv("PASSWORD")
        server   = os.getenv("SERVER")

        if not login or not password or not server:
            logger.warning("MT5 credentials missing from .env — metatrader-mcp will not connect")
            return McpServerConnection("metatrader-mcp", [], None)

        params = StdioServerParameters(
            command=PYTHON_EXE,
            args=[
                "-m", "metatrader_mcp.cli",
                "--login", login,
                "--password", password,
                "--server", server,
                "--transport", "stdio",
            ],
            env={
                **os.environ,
                "PYTHONPATH": os.path.join(METATRADER_MCP_DIR, "src"),
            }
        )
        return await self._connect_server("metatrader-mcp", params)

    async def connect_tradingview(self) -> McpServerConnection:
        """Connect to tradingview-mcp server via stdio."""
        if not HAS_MCP:
            return McpServerConnection("tradingview-mcp", [], None)

        params = StdioServerParameters(
            command=PYTHON_EXE,
            args=["-m", "tradingview_mcp.server", "--transport", "stdio"],
            env={
                **os.environ,
                "PYTHONPATH": os.path.join(TRADINGVIEW_MCP_DIR, "src"),
            }
        )
        return await self._connect_server("tradingview-mcp", params)

    # ─── Lifecycle ──────────────────────────────────────────────

    async def start(self):
        """Connect to all MCP servers and start reconnect loop."""
        if not HAS_MCP:
            logger.warning("MCP SDK not installed. Run: pip install mcp")
            self.servers["metatrader-mcp"]  = McpServerConnection("metatrader-mcp", [], None)
            self.servers["tradingview-mcp"] = McpServerConnection("tradingview-mcp", [], None)
            return

        logger.info("Starting MCP Hub — connecting to servers...")
        mt5_conn, tv_conn = await asyncio.gather(
            self.connect_metatrader(),
            self.connect_tradingview(),
            return_exceptions=True,
        )

        if isinstance(mt5_conn, McpServerConnection):
            self.servers["metatrader-mcp"] = mt5_conn
        if isinstance(tv_conn, McpServerConnection):
            self.servers["tradingview-mcp"] = tv_conn

        logger.info(f"MCP Hub started. Servers: {list(self.servers.keys())}")

        # Start background reconnect watcher
        self._reconnect_task = asyncio.create_task(self._reconnect_loop())

    async def _reconnect_loop(self):
        """Periodically reconnect any disconnected servers."""
        while True:
            await asyncio.sleep(RECONNECT_INTERVAL)
            for name, server in list(self.servers.items()):
                if not server.connected:
                    logger.info(f"Attempting reconnect to {name}...")
                    if name == "metatrader-mcp":
                        new_conn = await self.connect_metatrader()
                    else:
                        new_conn = await self.connect_tradingview()
                    if new_conn.connected:
                        self.servers[name] = new_conn
                        logger.info(f"Reconnected to {name}")

    async def stop(self):
        """Clean up all connections."""
        if self._reconnect_task:
            self._reconnect_task.cancel()
        try:
            await self._exit_stack.aclose()
        except Exception as e:
            logger.error(f"Error closing MCP connections: {e}")
        for name in self.servers:
            self.servers[name].connected = False
        logger.info("MCP Hub stopped")

    # ─── Tool Access ────────────────────────────────────────────

    async def call_tool(self, server_name: str, tool_name: str, arguments: dict | None = None) -> dict:
        """Call a tool on a specific MCP server."""
        server = self.servers.get(server_name)
        if not server:
            return {"error": f"Server '{server_name}' not found"}
        if not server.connected or not server.session:
            return {"error": f"Server '{server_name}' is not connected"}

        try:
            result = await server.session.call_tool(tool_name, arguments or {})
            if hasattr(result, "content"):
                content = []
                for item in result.content:
                    if hasattr(item, "text"):
                        content.append(item.text)
                    elif hasattr(item, "data"):
                        content.append(str(item.data))
                    else:
                        content.append(str(item))
                return {"success": True, "content": content}
            return {"success": True, "content": [str(result)]}
        except Exception as e:
            return {"error": f"Tool call failed: {e}"}

    async def list_all_tools(self) -> dict:
        """List all tools from all connected servers."""
        result = {}
        for name, server in self.servers.items():
            result[name] = {"connected": server.connected, "tools": server.tools}
        return result

    def get_tools_as_ollama_schema(self) -> list[dict]:
        """
        Convert all connected MCP tools into Ollama tool-call format.
        Returns a list of tool dicts that can be passed directly to Ollama's /api/chat.
        """
        tools = []
        for server_name, server in self.servers.items():
            if not server.connected:
                continue
            for tool in server.tools:
                fn_name = _sanitize_tool_name(server_name, tool["name"])
                schema = tool.get("inputSchema") or {"type": "object", "properties": {}}
                # Remove $schema or other non-standard keys Ollama might reject
                schema = {k: v for k, v in schema.items() if k in ("type", "properties", "required")}
                tools.append({
                    "type": "function",
                    "function": {
                        "name": fn_name,
                        "description": f"[{server_name}] {tool['description'][:300]}",
                        "parameters": schema,
                    }
                })
        return tools

    async def get_tools_for_chat(self) -> str:
        """Formatted string of all MCP tools (legacy, used by old UI)."""
        lines = ["📡 **MCP Tools Available**"]
        for name, server in self.servers.items():
            status = "✅ Connected" if server.connected else "❌ Disconnected"
            lines.append(f"\n**{name}** — {status}")
            for tool in server.tools:
                desc = tool["description"][:80] if tool["description"] else "No description"
                lines.append(f"  • `{tool['name']}` — {desc}")
        return "\n".join(lines)


# Module-level singleton
mcp_hub = McpHub()
