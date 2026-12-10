"""Quick-add helpers for external MCP servers.

Two routes make a pasted link usable in one step:

- ``POST /api/extensions/mcp/resolve`` turns whatever the operator pasted — a
  GitHub repository, a hosted MCP endpoint, an ``npx``/``uvx`` command, or a
  Claude/Cursor ``mcpServers`` JSON block — into a draft server config the
  Settings form can accept. GitHub repositories are inspected through their
  public ``package.json`` / ``pyproject.toml`` / README so the draft carries the
  project's own run command instead of a guess.
- ``POST /api/extensions/mcp/test`` starts the draft server once and lists the
  tools it exposes, so a broken install is visible before it is saved.

The test route runs a command the operator typed, which is the same trust the
saved config already carries; it is gated on the settings-write credential.
"""

from __future__ import annotations

import json
import re
import shlex
import threading
import time
import tomllib
from typing import Literal
from urllib.parse import urlparse

import httpx
from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field, ValidationError

from src.config.schema import MCPServerConfig

_SERVER_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
_HOSTED_MCP_RE = re.compile(
    r"https://(?!github\.com)[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::\d+)?(?:/[a-z0-9._~-]+)*/mcp(?:/|\b)",
    re.IGNORECASE,
)
_GITHUB_RE = re.compile(
    r"^(?:https?://)?(?:www\.)?github\.com/(?P<owner>[A-Za-z0-9_.-]+)/(?P<repo>[A-Za-z0-9_.-]+?)(?:\.git)?/?$"
)
_MAX_SOURCE_CHARS = 8000
_MAX_FETCH_BYTES = 400_000
_MAX_REMOTE_PROBE_SECONDS = 60.0
_USER_AGENT = "Omega-AI-mcp-quick-add/1.0 (+https://github.com/Omegaiconz13/Vibe-Trading)"


class MCPResolveRequest(BaseModel):
    """Whatever the operator pasted into the quick-add field."""

    source: str = Field(min_length=1, max_length=_MAX_SOURCE_CHARS)


class MCPTestRequest(BaseModel):
    """A draft server, tested before it is written to the config."""

    transport: Literal["stdio", "sse", "streamableHttp"] = "stdio"
    command: str = Field(default="", max_length=512)
    args: list[str] = Field(default_factory=list, max_length=64)
    url: str = Field(default="", max_length=2048)
    env: dict[str, str] = Field(default_factory=dict)
    headers: dict[str, str] = Field(default_factory=dict)
    tool_timeout: float = Field(default=30.0, ge=0.1, le=600)


def slugify_server_name(value: str) -> str:
    """Turn a package, host, or repository name into a valid server name.

    Args:
        value: Free-form label, e.g. ``@luxalgo/mcp`` or ``mcp.luxalgo.com``.

    Returns:
        A lowercase name matching the settings name rule, or ``"mcp-server"``
        when nothing usable is left.
    """
    text = value.strip().lower()
    text = text.split("?")[0].split("#")[0]
    text = text.removeprefix("@").replace("/", "-")
    text = re.sub(r"[^a-z0-9._-]+", "-", text)
    text = re.sub(r"-{2,}", "-", text).strip("-._")
    return text[:64] if _SERVER_NAME_RE.fullmatch(text[:64] or "") else "mcp-server"


def _host_slug(host: str) -> str:
    """Derive a short server name from a hostname, dropping a leading ``mcp``."""
    labels = [part for part in host.lower().split(".") if part]
    if labels and labels[0] in {"mcp", "www", "api", "mcp-server"}:
        labels = labels[1:]
    if len(labels) > 1 and labels[-1] in {"com", "io", "ai", "dev", "app", "co", "net", "org"}:
        labels = labels[:-1]
    return slugify_server_name("-".join(labels) or host)


def _draft(
    *,
    name: str,
    transport: Literal["stdio", "sse", "streamableHttp"],
    source_kind: Literal["json", "command", "url", "github"],
    source: str,
    command: str = "",
    args: list[str] | None = None,
    url: str = "",
    env_keys: list[str] | None = None,
    header_keys: list[str] | None = None,
    notes: list[str] | None = None,
    repo_url: str = "",
) -> dict:
    """Build the draft payload the Settings form consumes."""
    return {
        "name": name,
        "transport": transport,
        "command": command,
        "args": list(args or []),
        "url": url,
        "env_keys": list(env_keys or []),
        "header_keys": list(header_keys or []),
        "tool_timeout": 30.0,
        "notes": list(notes or []),
        "source_kind": source_kind,
        "source": source,
        "repo_url": repo_url,
    }


def _server_from_mapping(name: str, entry: dict, notes: list[str]) -> dict | None:
    """Map one ``mcpServers`` entry onto a draft, or ``None`` when unusable."""
    if not isinstance(entry, dict):
        return None
    url = str(entry.get("url") or entry.get("serverUrl") or "").strip()
    command = str(entry.get("command") or "").strip()
    if not url and not command:
        return None
    env = entry.get("env") if isinstance(entry.get("env"), dict) else {}
    headers = entry.get("headers") if isinstance(entry.get("headers"), dict) else {}
    if url:
        declared = str(entry.get("type") or entry.get("transport") or "").strip().lower()
        transport: Literal["sse", "streamableHttp"] = "sse" if declared == "sse" or url.endswith("/sse") else "streamableHttp"
        return _draft(
            name=slugify_server_name(name),
            transport=transport,
            source_kind="json",
            source="json",
            url=url,
            header_keys=sorted(headers),
            notes=notes,
        )
    raw_args = entry.get("args")
    args = [str(arg) for arg in raw_args] if isinstance(raw_args, list) else []
    return _draft(
        name=slugify_server_name(name),
        transport="stdio",
        source_kind="json",
        source="json",
        command=command,
        args=args,
        env_keys=sorted(env),
        notes=notes,
    )


def parse_mcp_json(source: str) -> list[dict] | None:
    """Parse a pasted ``mcpServers`` JSON block (Claude Desktop, Cursor, VS Code).

    Args:
        source: The pasted text; it may be the full object or just one entry.

    Returns:
        One draft per server in the block; empty when the text is not that JSON.
    """
    try:
        payload = json.loads(source)
    except (ValueError, TypeError):
        return None
    if not isinstance(payload, dict):
        return None
    block = payload.get("mcpServers") or payload.get("mcp_servers") or payload.get("servers")
    entries: list[tuple[str, dict]] = []
    if isinstance(block, dict):
        entries = [(str(key), value) for key, value in block.items()]
    elif isinstance(block, list):
        for item in block:
            if isinstance(item, dict):
                label = item.get("name") or item.get("serverName") or "mcp-server"
                entries.append((str(label), item))
    if not entries and ("command" in payload or "url" in payload or "serverUrl" in payload):
        entries = [(str(payload.get("name") or "mcp-server"), payload)]
    drafts = []
    for name, entry in entries[:8]:
        draft = _server_from_mapping(name, entry, [])
        if draft:
            drafts.append(draft)
    return drafts


def parse_command(source: str) -> dict | None:
    """Read a launch command such as ``npx -y @luxalgo/mcp`` as a stdio draft."""
    try:
        parts = shlex.split(source, posix=True)
    except ValueError:
        return None
    if not parts:
        return None
    head = parts[0]
    looks_like_command = (
        head in {"npx", "uvx", "uv", "pipx", "docker", "node", "python", "python3", "deno", "bunx", "bun"}
        or head.startswith(("./", "../", "/"))
        or (len(parts) > 1 and head.endswith((".js", ".mjs", ".py")))
    )
    if not looks_like_command:
        return None
    package = ""
    for index, part in enumerate(parts[1:], start=1):
        if part in {"-y", "--yes", "-p", "--package", "--from"}:
            continue
        if part.startswith("-"):
            continue
        package = part
        break
    name_source = package or head
    if head in {"docker"}:
        name_source = "docker-mcp"
    notes = []
    if head in {"npx", "bunx"}:
        notes.append("Needs Node.js on this machine; the first run downloads the package.")
    elif head in {"uvx", "pipx"}:
        notes.append("Needs Python tooling (uv or pipx) on this machine; the first run installs the package.")
    return _draft(
        name=slugify_server_name(name_source),
        transport="stdio",
        source_kind="command",
        source=source,
        command=head,
        args=parts[1:],
        notes=notes,
    )


def github_slug(source: str) -> tuple[str, str] | None:
    """Return ``(owner, repo)`` for a GitHub repository URL or ``owner/repo``."""
    match = _GITHUB_RE.match(source.strip())
    if match:
        return match.group("owner"), match.group("repo")
    shorthand = re.fullmatch(r"([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", source.strip())
    if shorthand and "." not in shorthand.group(1):
        return shorthand.group(1), shorthand.group(2)
    return None


def _fetch_github_file(owner: str, repo: str, path: str) -> str | None:
    """Read one file from a public repository's default branch, or ``None``."""
    url = f"https://raw.githubusercontent.com/{owner}/{repo}/HEAD/{path}"
    try:
        response = httpx.get(
            url,
            follow_redirects=True,
            timeout=6.0,
            headers={"User-Agent": _USER_AGENT},
        )
    except httpx.HTTPError:
        return None
    if response.status_code != 200 or len(response.content) > _MAX_FETCH_BYTES:
        return None
    return response.text


def _preferred_hosted_endpoint(readme: str) -> str:
    """Pick the most direct hosted ``/mcp`` endpoint a README advertises.

    A README often lists several (a canonical one plus per-client variants);
    the canonical host is the shortest one and normally starts with ``mcp.``.

    Args:
        readme: Repository README text.

    Returns:
        The chosen URL, or an empty string when the README names none.
    """
    candidates: list[str] = []
    for match in _HOSTED_MCP_RE.finditer(readme):
        url = match.group(0).rstrip(").,;`'\"")
        if url not in candidates:
            candidates.append(url)
    if not candidates:
        return ""

    def rank(url: str) -> tuple[int, int, int]:
        host = urlparse(url).hostname or ""
        labels = host.split(".")
        return (0 if labels[0] in {"mcp", "mcp-server"} else 1, len(labels), len(url))

    return sorted(candidates, key=rank)[0]


def resolve_github_repository(
    owner: str,
    repo: str,
    *,
    fetch_file=_fetch_github_file,
) -> dict:
    """Inspect a public repository and draft the command its README documents.

    Args:
        owner: GitHub owner or organisation.
        repo: Repository name.
        fetch_file: Reader for ``(owner, repo, path)``; tests inject a stub.

    Returns:
        The draft, with a hosted endpoint offered first when the README names one.
    """
    repo_url = f"https://github.com/{owner}/{repo}"
    drafts: list[dict] = []

    readme = fetch_file(owner, repo, "README.md")
    hosted = ""
    if readme:
        hosted = _preferred_hosted_endpoint(readme)

    package_json = fetch_file(owner, repo, "package.json")
    if package_json:
        try:
            package_name = str(json.loads(package_json).get("name") or "").strip()
        except ValueError:
            package_name = ""
        if package_name:
            drafts.append(
                _draft(
                    name=slugify_server_name(package_name),
                    transport="stdio",
                    source_kind="github",
                    source=repo_url,
                    command="npx",
                    args=["-y", package_name],
                    notes=["Runs the published npm package; Node.js must be installed."],
                    repo_url=repo_url,
                )
            )

    pyproject = fetch_file(owner, repo, "pyproject.toml")
    if pyproject:
        try:
            project_name = str(tomllib.loads(pyproject).get("project", {}).get("name") or "").strip()
        except (tomllib.TOMLDecodeError, AttributeError):
            project_name = ""
        if project_name:
            drafts.append(
                _draft(
                    name=slugify_server_name(project_name),
                    transport="stdio",
                    source_kind="github",
                    source=repo_url,
                    command="uvx",
                    args=["--from", f"git+{repo_url}.git", project_name],
                    notes=["Runs the project straight from git; uv must be installed."],
                    repo_url=repo_url,
                )
            )

    if hosted:
        primary = _draft(
            name=_host_slug(urlparse(hosted).hostname or repo),
            transport="streamableHttp",
            source_kind="github",
            source=repo_url,
            url=hosted,
            notes=["Hosted endpoint published by the project — no install, connect straight away."],
            repo_url=repo_url,
        )
        alternatives = drafts
    elif drafts:
        primary = drafts[0]
        alternatives = drafts[1:]
    else:
        primary = _draft(
            name=slugify_server_name(repo),
            transport="stdio",
            source_kind="github",
            source=repo_url,
            command="uvx",
            args=["--from", f"git+{repo_url}.git", slugify_server_name(repo)],
            notes=[
                "No package manifest was found at the repository root. Check the README for the exact run command and adjust it here.",
            ],
            repo_url=repo_url,
        )
        alternatives = []
    return {**primary, "alternatives": alternatives}


def resolve_url(source: str, *, fetch_file=_fetch_github_file) -> dict:
    """Draft a remote MCP server (or a GitHub repository) from a URL."""
    repo = github_slug(source)
    if repo:
        return resolve_github_repository(*repo, fetch_file=fetch_file)
    parsed = urlparse(source if "://" in source else f"https://{source}")
    host = parsed.hostname or ""
    transport: Literal["sse", "streamableHttp"] = "sse" if parsed.path.rstrip("/").endswith("/sse") else "streamableHttp"
    notes = []
    if parsed.scheme == "http":
        notes.append("Plain HTTP: use it only on a network you trust.")
    if not parsed.path or parsed.path == "/":
        notes.append("Most MCP servers publish their endpoint at /mcp; check the provider's documentation.")
    return _draft(
        name=_host_slug(host or source),
        transport=transport,
        source_kind="url",
        source=source,
        url=parsed.geturl(),
        notes=notes,
    )


def resolve_source(source: str, *, fetch_file=_fetch_github_file) -> dict:
    """Resolve any pasted source into a draft external MCP server.

    Args:
        source: GitHub URL, endpoint URL, launch command, or ``mcpServers`` JSON.
        fetch_file: Reader used for GitHub inspection; tests inject a stub.

    Returns:
        Draft server config with ``alternatives`` when more than one way to run
        the server was found.

    Raises:
        HTTPException: 400 when the text matches none of the supported shapes.
    """
    text = source.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Paste a link, a command, or a server JSON block.")

    drafts = parse_mcp_json(text)
    if drafts:
        primary = drafts[0]
        primary.setdefault("notes", [])
        return {**primary, "alternatives": drafts[1:]}

    command = parse_command(text)
    if command:
        return {**command, "alternatives": []}

    if not text.startswith(("http://", "https://")):
        shorthand = github_slug(text)
        if shorthand:
            return resolve_github_repository(*shorthand, fetch_file=fetch_file)

    if text.startswith(("http://", "https://")) or re.fullmatch(r"[A-Za-z0-9_.-]+\.[A-Za-z]{2,}(/\S*)?", text):
        return resolve_url(text, fetch_file=fetch_file)

    raise HTTPException(
        status_code=400,
        detail="That does not look like a GitHub link, an MCP endpoint, a launch command, or an mcpServers JSON block.",
    )


def probe_server(payload: MCPTestRequest) -> dict:
    """Start a draft server once and report the tools it exposes.

    Args:
        payload: The draft server config from the Settings form.

    Returns:
        ``{"ok": bool, "tools": [...], "error": str, "elapsed_ms": int}``. A
        server that fails to start is reported here rather than raised, so the
        form can show the reason inline.
    """
    try:
        server = MCPServerConfig.model_validate(
            {
                "type": payload.transport,
                "command": payload.command.strip(),
                "args": [arg for arg in payload.args if arg],
                "url": payload.url.strip(),
                "env": payload.env,
                "headers": payload.headers,
                "tool_timeout": payload.tool_timeout,
            }
        )
    except ValidationError as exc:
        detail = "; ".join(
            f"{'.'.join(str(part) for part in error.get('loc', ()))}: {error.get('msg', 'invalid value')}".strip(": ")
            for error in exc.errors()[:4]
        )
        return {"ok": False, "tools": [], "error": detail or "Invalid server configuration.", "elapsed_ms": 0}

    # Imported here: the adapter pulls in the whole transport stack, and the
    # resolve route should stay usable even if it cannot load.
    from src.tools.mcp import MCPServerAdapter

    started = time.monotonic()
    outcome: dict = {"ok": False, "tools": [], "error": "The server did not answer in time.", "elapsed_ms": 0}

    def run() -> None:
        try:
            adapter = MCPServerAdapter(
                "probe",
                server,
                interactive_oauth=False,
                max_list_tools_attempts=1,
            )
            specs = adapter.discover_tools()
            outcome.update(
                ok=True,
                error="",
                tools=[
                    {"name": spec.remote_name, "description": (spec.description or "").strip()[:240]}
                    for spec in specs
                ],
            )
        except Exception as exc:  # noqa: BLE001 - every failure is reported to the operator
            outcome.update(ok=False, error=f"{type(exc).__name__}: {exc}"[:800])

    thread = threading.Thread(target=run, name="mcp-probe", daemon=True)
    thread.start()
    thread.join(timeout=min(_MAX_REMOTE_PROBE_SECONDS, max(15.0, payload.tool_timeout + 20.0)))
    if thread.is_alive():
        outcome.update(ok=False, error="The server did not answer in time.", tools=[])
    outcome["elapsed_ms"] = int((time.monotonic() - started) * 1000)
    outcome["tool_count"] = len(outcome["tools"])
    return outcome


def register_mcp_discovery_routes(app: FastAPI, read_auth, write_auth) -> None:
    """Mount the quick-add resolver and the pre-save connection test."""

    @app.post("/api/extensions/mcp/resolve", dependencies=[Depends(read_auth)])
    def post_resolve(payload: MCPResolveRequest):
        """Turn a pasted link, command, or JSON block into a draft server."""
        return resolve_source(payload.source)

    @app.post("/api/extensions/mcp/test", dependencies=[Depends(write_auth)])
    def post_test(payload: MCPTestRequest):
        """Start the draft server once and list its tools."""
        return probe_server(payload)
