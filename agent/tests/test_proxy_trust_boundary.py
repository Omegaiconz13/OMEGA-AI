"""A hosting proxy may only tighten auth, never become a local client.

The Sites Worker forwards browser requests to a loopback tunnel. Without an
explicit boundary the backend would see a loopback peer and, with no
``API_AUTH_KEY`` configured, authorise every public caller as an operator.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from src.api import security
from src.config.accessor import reset_env_config


def _request(*, headers: dict[str, str] | None = None, method: str = "GET"):
    return SimpleNamespace(
        client=SimpleNamespace(host="127.0.0.1"),
        headers=headers or {},
        method=method,
        url=SimpleNamespace(port=8000, scheme="http"),
    )


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("API_AUTH_KEY", raising=False)
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    monkeypatch.delenv("VIBE_TRADING_EXTRA_CORS_ORIGINS", raising=False)
    reset_env_config()
    yield
    reset_env_config()


def test_a_loopback_peer_is_still_a_local_client_without_the_marker() -> None:
    assert security._is_local_client(_request()) is True


def test_a_proxied_request_is_never_a_local_client() -> None:
    request = _request(headers={security.PROXY_MARKER_HEADER: "1"})

    assert security._is_local_client(request) is False


def test_a_proxied_request_cannot_fall_back_to_loopback_trust() -> None:
    request = _request(headers={security.PROXY_MARKER_HEADER: "1"}, method="POST")

    with pytest.raises(HTTPException) as caught:
        security._validate_api_auth(request=request, cred=None)

    assert caught.value.status_code == 403
    assert "API_AUTH_KEY" in caught.value.detail


def test_a_configured_web_origin_passes_the_cross_site_check(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VIBE_TRADING_EXTRA_CORS_ORIGINS", "https://omega-ai.freebuff.site")
    reset_env_config()

    security._reject_cross_site_browser_request(
        _request(
            headers={
                "origin": "https://omega-ai.freebuff.site",
                "sec-fetch-site": "same-origin",
            }
        )
    )


def test_an_unconfigured_origin_is_still_rejected() -> None:
    with pytest.raises(HTTPException) as caught:
        security._reject_cross_site_browser_request(
            _request(headers={"origin": "https://evil.example", "sec-fetch-site": "same-origin"})
        )

    assert caught.value.status_code == 403
