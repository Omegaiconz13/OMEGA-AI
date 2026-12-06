"""Settings routes for external MCP servers, skills, and local connector plugins.

This module deliberately exposes **summaries**, never stored secrets. MCP
environment values, HTTP headers, and OAuth client secrets remain in the
operator's JSON config and are preserved on update when a field is left blank.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field, ValidationError

from src.config.loader import _read_config_file, load_agent_config
from src.config.paths import get_config_path
from src.config.schema import AgentConfig, MCPServerConfig
from src.config.writer import _WRITE_LOCK as _CONFIG_WRITE_LOCK
from src.config.writer import _write_json_atomically
from src.product.resources.skills import SkillsLoader, USER_SKILLS_DIR
from src.trading.local_plugins import discover_plugins, plugin_root

_SERVER_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")


class MCPServerUpsertRequest(BaseModel):
    """One external MCP server as edited in Settings."""

    transport: Literal["stdio", "sse", "streamableHttp"] = "stdio"
    command: str = ""
    args: list[str] = Field(default_factory=list)
    url: str = ""
    env: dict[str, str] = Field(default_factory=dict)
    headers: dict[str, str] = Field(default_factory=dict)
    enabled_tools: list[str] = Field(default_factory=lambda: ["*"])
    tool_timeout: float = Field(default=30.0, ge=0.1)


def _display_path(path: Path) -> str:
    """Render the home directory as ``~`` so the UI stays readable."""
    try:
        return str(path).replace(str(Path.home()), "~", 1)
    except OSError:
        return str(path)


def _validation_detail(exc: ValidationError) -> str:
    """Describe validation failures without echoing submitted secret values."""
    parts: list[str] = []
    for error in exc.errors()[:4]:
        location = ".".join(str(part) for part in error.get("loc", ()) if part != "__root__")
        parts.append(f"{location}: {error.get('msg', 'invalid value')}" if location else str(error.get("msg", "invalid value")))
    return "; ".join(parts)


def _server_summary(name: str, server: MCPServerConfig) -> dict:
    """Return safe metadata for one configured external MCP server."""
    transport = server.resolved_transport()
    return {
        "name": name,
        "transport": transport,
        "command": server.command if transport == "stdio" else "",
        "args": list(server.args) if transport == "stdio" else [],
        "url": server.url if transport != "stdio" else "",
        "enabled_tools": list(server.enabled_tools),
        "tool_timeout": server.tool_timeout,
        "env_keys": sorted(server.env.keys()) if transport == "stdio" else [],
        "header_keys": sorted(server.headers.keys()) if transport != "stdio" else [],
        "has_auth": server.auth is not None,
    }


def _skills_snapshot() -> list[dict]:
    """List bundled and user skills with their source and category."""
    skills = []
    for skill in SkillsLoader().skills:
        directory = skill.dir_path
        source = "user" if directory and USER_SKILLS_DIR in directory.parents else "bundled"
        skills.append({
            "name": skill.name,
            "description": skill.description,
            "category": skill.category or "other",
            "source": source,
        })
    return sorted(skills, key=lambda item: (item["category"], item["name"]))


def _plugins_snapshot() -> tuple[list[dict], list[dict], str]:
    """List installed read-only connector plugins without credential values."""
    plugins, errors = discover_plugins()
    public = []
    for plugin in plugins:
        public.append({
            "label": plugin.profile.label,
            "profile_id": plugin.profile.id,
            "connector": plugin.profile.connector,
            "auth_type": plugin.auth_type,
            "directory": _display_path(plugin.directory),
            "credential_fields": [field.to_dict() for field in plugin.credential_fields],
        })
    return public, errors, _display_path(plugin_root())


def extensions_snapshot() -> dict:
    """Return the current extension inventory for the Settings surface."""
    config_path = get_config_path()
    config_error: str | None = None
    trusted_config = load_agent_config()
    if config_path.exists():
        try:
            AgentConfig.model_validate(_read_config_file(config_path))
        except (OSError, ValueError, ValidationError) as exc:
            config_error = _validation_detail(exc) if isinstance(exc, ValidationError) else str(exc)

    servers = [
        _server_summary(name, server)
        for name, server in sorted(trusted_config.mcp_servers.items())
    ]
    plugins, plugin_errors, plugin_directory = _plugins_snapshot()
    return {
        "config_path": _display_path(config_path),
        "writable": config_path.suffix.lower() == ".json",
        "config_error": config_error,
        "mcp_servers": servers,
        "skills": _skills_snapshot(),
        "skills_directory": _display_path(USER_SKILLS_DIR),
        "plugins": plugins,
        "plugin_errors": plugin_errors,
        "plugin_directory": plugin_directory,
        "mcp_plugin": {
            "command": "vibe-trading-mcp",
            "transport": "stdio",
            "config": {
                "mcpServers": {
                    "vibe-trading": {"command": "vibe-trading-mcp"},
                },
            },
        },
    }


def _read_raw_config(path: Path) -> dict:
    """Read the active JSON object or raise a stable, safe HTTP error."""
    if path.suffix.lower() != ".json":
        raise HTTPException(
            status_code=409,
            detail="MCP servers can only be edited when the active agent config is JSON.",
        )
    if not path.exists():
        return {}
    try:
        payload = _read_config_file(path)
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=409, detail=f"Agent config could not be read: {exc}") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=409, detail="Agent config must be a JSON object.")
    return payload


def _write_servers(name: str, payload: MCPServerUpsertRequest | None) -> None:
    """Add, replace, or remove one server while preserving sibling settings."""
    path = get_config_path()
    with _CONFIG_WRITE_LOCK:
        raw = _read_raw_config(path)
        # The documented spelling is camelCase; tolerate a snake_case file
        # rather than writing a second, conflicting server map beside it.
        servers_key = "mcpServers" if "mcpServers" in raw or "mcp_servers" not in raw else "mcp_servers"
        servers = raw.get(servers_key, {})
        if not isinstance(servers, dict):
            raise HTTPException(status_code=409, detail=f"Agent config '{servers_key}' must be an object.")

        if payload is None:
            servers.pop(name, None)
        else:
            existing = servers.get(name)
            existing = existing if isinstance(existing, dict) else {}
            transport = payload.transport
            # Start from the existing block so operator-owned fields this API
            # does not surface (OAuth config, initTimeout, future keys) survive.
            data: dict = {
                **existing,
                "type": transport,
                "toolTimeout": payload.tool_timeout,
                "enabledTools": payload.enabled_tools,
            }
            if transport == "stdio":
                data.pop("url", None)
                data.pop("headers", None)
                data.pop("auth", None)
                data["command"] = payload.command.strip()
                data["args"] = [arg for arg in payload.args if arg]
                old_env = existing.get("env") if isinstance(existing.get("env"), dict) else {}
                data["env"] = {
                    **old_env,
                    **{key.strip(): value for key, value in payload.env.items() if key.strip() and value},
                }
            else:
                data.pop("command", None)
                data.pop("args", None)
                data.pop("env", None)
                data["url"] = payload.url.strip()
                old_headers = existing.get("headers") if isinstance(existing.get("headers"), dict) else {}
                data["headers"] = {
                    **old_headers,
                    **{key.strip(): value for key, value in payload.headers.items() if key.strip() and value},
                }

            try:
                server = MCPServerConfig.model_validate(data)
            except ValidationError as exc:
                raise HTTPException(status_code=400, detail=_validation_detail(exc)) from exc
            servers[name] = server.model_dump(by_alias=True, mode="json", exclude_none=True)

        raw[servers_key] = servers
        try:
            AgentConfig.model_validate(raw)
        except ValidationError as exc:
            raise HTTPException(status_code=400, detail=_validation_detail(exc)) from exc
        try:
            _write_json_atomically(path, raw)
        except OSError as exc:
            raise HTTPException(status_code=500, detail=f"Agent config could not be written: {exc}") from exc


def register_extensions_routes(app: FastAPI, read_auth, write_auth) -> None:
    """Mount the extension inventory and MCP server mutation routes."""

    @app.get("/api/extensions", dependencies=[Depends(read_auth)])
    def get_extensions():
        """Return MCP server summaries, installed skills, and connector plugins."""
        return extensions_snapshot()

    @app.put("/api/extensions/mcp-servers/{name}", dependencies=[Depends(write_auth)])
    def put_mcp_server(name: str, payload: MCPServerUpsertRequest):
        """Create or update one external MCP server without exposing its secrets."""
        if not _SERVER_NAME_RE.fullmatch(name):
            raise HTTPException(
                status_code=400,
                detail="Server names must start with a letter or number and use lowercase letters, numbers, dot, dash, or underscore.",
            )
        _write_servers(name, payload)
        return extensions_snapshot()

    @app.delete("/api/extensions/mcp-servers/{name}", dependencies=[Depends(write_auth)])
    def delete_mcp_server(name: str):
        """Remove one external MCP server from the operator config."""
        if not _SERVER_NAME_RE.fullmatch(name):
            raise HTTPException(status_code=400, detail="Invalid MCP server name.")
        _write_servers(name, None)
        return extensions_snapshot()
