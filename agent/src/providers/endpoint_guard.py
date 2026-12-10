"""Keep a user-supplied model endpoint on the public internet at connect time."""

from __future__ import annotations

import ipaddress
import socket
import urllib.request
from typing import Any
from urllib.parse import urlsplit

import anyio
import httpcore
import httpx


# Fake-IP proxies use the RFC 2544 range and resolve the real endpoint themselves.
_FAKE_IP_RANGE = ipaddress.ip_network("198.18.0.0/15")


def is_loopback_host(host: str) -> bool:
    """Return whether a URL host is explicitly loopback.

    Only literal loopback hosts and the reserved ``localhost`` name qualify. A
    public name that merely resolves to 127.0.0.1 does not, so DNS rebinding
    is still refused.

    Args:
        host: Hostname or IP literal from a URL, without brackets.

    Returns:
        True for localhost, ``*.localhost`` and loopback IP literals.
    """
    normalized = (host or "").strip().lower().rstrip(".")
    if normalized == "localhost" or normalized.endswith(".localhost"):
        return True
    try:
        address = ipaddress.ip_address(normalized)
    except ValueError:
        return False
    mapped = getattr(address, "ipv4_mapped", None)
    return (mapped or address).is_loopback


def is_loopback_url(url: str) -> bool:
    """Return whether a URL targets an explicitly loopback host."""
    return is_loopback_host(urlsplit(url).hostname or "")


def is_non_public_address(
    address: ipaddress.IPv4Address | ipaddress.IPv6Address,
    *,
    resolved: bool = False,
    allow_loopback: bool = False,
) -> bool:
    """Return whether an endpoint address is outside the public internet.

    Args:
        address: The literal or resolved endpoint address. IPv4-mapped IPv6 addresses are checked as
            IPv4.
        resolved: Whether the address came from DNS, where the fake-IP range is allowed.
        allow_loopback: Whether an explicitly configured loopback endpoint may connect. Private,
            link-local and metadata ranges remain disallowed.

    Returns:
        True when the endpoint address is disallowed for a direct connection.
    """
    mapped = getattr(address, "ipv4_mapped", None)
    if mapped is not None:
        address = mapped
    if allow_loopback and address.is_loopback:
        return False
    if resolved and address in _FAKE_IP_RANGE:
        return False
    return not address.is_global or address.is_multicast


def proxy_applies(url: str) -> bool:
    """Return whether the process proxy settings route ``url`` through a proxy.

    Args:
        url: Endpoint URL whose scheme and hostname are checked.

    Returns:
        True when the process proxy settings cover the URL and the hostname does not bypass them.
    """
    parts = urlsplit(url)
    host = parts.hostname or ""
    proxies = urllib.request.getproxies()
    if not (proxies.get(parts.scheme) or proxies.get("all")):
        return False
    return not urllib.request.proxy_bypass(host)


def _checked_address(host: str, port: int, *, allow_loopback: bool = False) -> str:
    """Resolve ``host`` and return one address, refusing any non-public one."""
    # A loopback allowance applies only when the configured host itself is a
    # literal loopback name or address, never when a public name resolves there.
    loopback_ok = allow_loopback and is_loopback_host(host)
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise httpcore.ConnectError(f"Provider host {host!r} could not be resolved") from exc
    addresses = [ipaddress.ip_address(info[4][0]) for info in infos]
    if not addresses or any(
        is_non_public_address(address, resolved=True, allow_loopback=loopback_ok)
        for address in addresses
    ):
        raise httpcore.ConnectError(
            f"Provider host {host!r} resolves to a local or private network address"
        )
    return str(addresses[0])


class _PublicOnlyBackend(httpcore.NetworkBackend):
    """Sync network backend that connects only to checked public addresses."""

    def __init__(self, inner: httpcore.NetworkBackend, *, allow_loopback: bool = False) -> None:
        self._inner = inner
        self._allow_loopback = allow_loopback

    def connect_tcp(self, host: str, port: int, timeout: float | None = None,
                    local_address: str | None = None, socket_options: Any = None) -> httpcore.NetworkStream:
        return self._inner.connect_tcp(
            _checked_address(host, port, allow_loopback=self._allow_loopback), port, timeout=timeout,
            local_address=local_address, socket_options=socket_options,
        )

    def connect_unix_socket(self, path: str, timeout: float | None = None,
                            socket_options: Any = None) -> httpcore.NetworkStream:
        raise httpcore.ConnectError("Unix sockets are not provider endpoints")

    def sleep(self, seconds: float) -> None:
        self._inner.sleep(seconds)


class _AsyncPublicOnlyBackend(httpcore.AsyncNetworkBackend):
    """Async network backend that connects only to checked public addresses."""

    def __init__(self, inner: httpcore.AsyncNetworkBackend, *, allow_loopback: bool = False) -> None:
        self._inner = inner
        self._allow_loopback = allow_loopback

    async def connect_tcp(self, host: str, port: int, timeout: float | None = None,
                          local_address: str | None = None, socket_options: Any = None) -> httpcore.AsyncNetworkStream:
        address = await anyio.to_thread.run_sync(
            lambda: _checked_address(host, port, allow_loopback=self._allow_loopback)
        )
        return await self._inner.connect_tcp(
            address, port, timeout=timeout,
            local_address=local_address, socket_options=socket_options,
        )

    async def connect_unix_socket(self, path: str, timeout: float | None = None,
                                  socket_options: Any = None) -> httpcore.AsyncNetworkStream:
        raise httpcore.ConnectError("Unix sockets are not provider endpoints")

    async def sleep(self, seconds: float) -> None:
        await self._inner.sleep(seconds)


def _guard_pool(
    transport: httpx.HTTPTransport | httpx.AsyncHTTPTransport, *, allow_loopback: bool = False
) -> None:
    """Wrap the transport's connection pool backend in the public-only check."""
    pool = getattr(transport, "_pool", None)
    inner = getattr(pool, "_network_backend", None)
    if inner is None:
        raise RuntimeError("httpx transport layout changed; cannot install the endpoint guard")
    wrapper = _AsyncPublicOnlyBackend if isinstance(transport, httpx.AsyncHTTPTransport) else _PublicOnlyBackend
    pool._network_backend = wrapper(inner, allow_loopback=allow_loopback)


def public_only_async_client(
    *, endpoint: str | None = None, **client_kwargs: Any
) -> httpx.AsyncClient:
    """Build an async client whose every direct connection is checked.

    Args:
        endpoint: The provider URL this client will call. An explicitly loopback endpoint permits
            loopback while private, link-local and metadata addresses stay refused; the allowance
            is re-derived from the host actually dialled, so a public name that resolves to
            loopback is still rejected.
        **client_kwargs: Extra keyword arguments for the async client, such as timeouts or redirect
            policy.

    Returns:
        The async client with its direct-connection transport guarded.
    """
    transport = httpx.AsyncHTTPTransport(proxy=None, trust_env=True)
    _guard_pool(transport, allow_loopback=is_loopback_url(endpoint or ""))
    return httpx.AsyncClient(transport=transport, **client_kwargs)


def build_public_only_clients(
    *, endpoint: str | None = None, **client_kwargs: Any
) -> tuple[httpx.Client, httpx.AsyncClient]:
    """Build sync and async clients whose every direct connection is checked.

    Args:
        endpoint: The provider URL these clients will call; see :func:`public_only_async_client`.
        **client_kwargs: Extra keyword arguments for both clients, such as timeouts or redirect
            policy.

    Returns:
        A pair of guarded clients, synchronous first and asynchronous second.
    """
    sync_transport = httpx.HTTPTransport(proxy=None, trust_env=True)
    _guard_pool(sync_transport, allow_loopback=is_loopback_url(endpoint or ""))
    return (
        httpx.Client(transport=sync_transport, **client_kwargs),
        public_only_async_client(endpoint=endpoint, **client_kwargs),
    )
