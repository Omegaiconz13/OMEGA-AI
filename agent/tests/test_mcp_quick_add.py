"""Tests for the MCP quick-add resolver (no network, no installed servers)."""

from __future__ import annotations

import json

import pytest
from fastapi import HTTPException

from src.api.mcp_discovery_routes import (
    MCPTestRequest,
    github_slug,
    parse_command,
    parse_mcp_json,
    probe_server,
    resolve_source,
    slugify_server_name,
)


def _files(mapping: dict[str, str]):
    """Build a ``fetch_file`` stub from ``{path: text}``."""

    def fetch(owner: str, repo: str, path: str) -> str | None:
        return mapping.get(path)

    return fetch


def test_slugify_accepts_packages_hosts_and_repositories():
    assert slugify_server_name("@luxalgo/mcp") == "luxalgo-mcp"
    assert slugify_server_name("mcp.luxalgo.com") == "mcp.luxalgo.com"
    assert slugify_server_name("LuxAlgo MCP Server!") == "luxalgo-mcp-server"
    assert slugify_server_name("!!!") == "mcp-server"


def test_github_slug_reads_full_urls_shorthand_and_rejects_other_hosts():
    assert github_slug("https://github.com/LuxAlgo/luxalgo-mcp-server.git") == ("LuxAlgo", "luxalgo-mcp-server")
    assert github_slug("github.com/LuxAlgo/luxalgo-mcp-server") == ("LuxAlgo", "luxalgo-mcp-server")
    assert github_slug("LuxAlgo/luxalgo-mcp-server") == ("LuxAlgo", "luxalgo-mcp-server")
    assert github_slug("https://mcp.example.com/mcp") is None


def test_resolve_github_prefers_the_hosted_endpoint_and_keeps_the_package_as_alternative():
    fetch = _files(
        {
            "README.md": (
                "Add it in Claude: `https://claude.mcp.luxalgo.com/mcp`\n"
                "Any MCP client: `https://mcp.luxalgo.com/mcp`\n"
            ),
            "package.json": json.dumps({"name": "@luxalgo/mcp"}),
        }
    )

    draft = resolve_source("https://github.com/LuxAlgo/luxalgo-mcp-server.git", fetch_file=fetch)

    assert draft["transport"] == "streamableHttp"
    assert draft["url"] == "https://mcp.luxalgo.com/mcp"
    assert draft["name"] == "luxalgo"
    assert [alt["command"] for alt in draft["alternatives"]] == ["npx"]
    assert draft["alternatives"][0]["args"] == ["-y", "@luxalgo/mcp"]


def test_resolve_github_uses_pyproject_when_there_is_no_package_json():
    fetch = _files({"pyproject.toml": '[project]\nname = "mcp-server-git"\nversion = "1.0"\n'})

    draft = resolve_source("acme/mcp-server-git", fetch_file=fetch)

    assert draft["transport"] == "stdio"
    assert draft["command"] == "uvx"
    assert draft["args"] == ["--from", "git+https://github.com/acme/mcp-server-git.git", "mcp-server-git"]
    assert any("uv must be installed" in note for note in draft["notes"])


def test_resolve_github_without_manifests_says_so_instead_of_inventing_a_command():
    draft = resolve_source("acme/unknown-server", fetch_file=_files({}))

    assert draft["command"] == "uvx"
    assert any("Check the README" in note for note in draft["notes"])
    assert draft["alternatives"] == []


def test_resolve_command_splits_npx_and_notes_the_runtime():
    draft = resolve_source("npx -y @luxalgo/mcp")

    assert draft["transport"] == "stdio"
    assert draft["command"] == "npx"
    assert draft["args"] == ["-y", "@luxalgo/mcp"]
    assert draft["name"] == "luxalgo-mcp"
    assert any("Node.js" in note for note in draft["notes"])


def test_resolve_remote_endpoint_uses_streamable_http_and_sse_for_sse_paths():
    http_draft = resolve_source("https://mcp.luxalgo.com/mcp")
    assert http_draft["transport"] == "streamableHttp"
    assert http_draft["name"] == "luxalgo"

    sse_draft = resolve_source("https://api.example.com/sse")
    assert sse_draft["transport"] == "sse"
    assert sse_draft["name"] == "example"


def test_resolve_json_block_reads_every_server():
    payload = {
        "mcpServers": {
            "fetch": {"command": "uvx", "args": ["mcp-server-fetch"], "env": {"API_KEY": "x"}},
            "luxalgo": {"url": "https://mcp.luxalgo.com/mcp", "headers": {"Authorization": "Bearer x"}},
        }
    }
    drafts = parse_mcp_json(json.dumps(payload))

    assert drafts is not None
    assert [draft["name"] for draft in drafts] == ["fetch", "luxalgo"]
    assert drafts[0]["env_keys"] == ["API_KEY"]
    assert drafts[1]["transport"] == "streamableHttp"
    assert drafts[1]["header_keys"] == ["Authorization"]

    resolved = resolve_source(json.dumps(payload))
    assert resolved["name"] == "fetch"
    assert [alt["name"] for alt in resolved["alternatives"]] == ["luxalgo"]


def test_unknown_text_is_rejected_with_a_helpful_message():
    with pytest.raises(HTTPException) as caught:
        resolve_source("just some words")

    assert caught.value.status_code == 400
    assert "GitHub link" in str(caught.value.detail)


def test_probe_reports_invalid_configuration_instead_of_raising():
    outcome = probe_server(MCPTestRequest(transport="stdio", command=""))

    assert outcome["ok"] is False
    assert outcome["tools"] == []
    assert "command" in outcome["error"].lower()


def test_parse_command_ignores_prose():
    assert parse_command("run the server please") is None
