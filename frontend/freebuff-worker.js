/**
 * Freebuff Sites entrypoint for the Omega AI frontend.
 *
 * Static assets stay on Sites. The Python API is reached through /backend,
 * which this Worker proxies to the private HTTPS tunnel in API_ORIGIN. The
 * tunnel URL is a Worker secret, never shipped in the browser bundle.
 */
const API_PREFIX = "/backend";

/**
 * Header the backend uses to recognise a request forwarded by this proxy.
 *
 * It is not identity and grants nothing: the backend only uses it to *remove*
 * loopback trust. A browser that sets it by hand therefore loses the dev-mode
 * fallback instead of gaining it.
 */
const PROXY_MARKER = "x-omega-proxy";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
      return proxyApi(request, env, url);
    }
    return env.ASSETS.fetch(request);
  },
};

async function proxyApi(request, env, url) {
  if (!env.API_ORIGIN) {
    return new Response("Backend is not configured", { status: 503 });
  }
  const target = new URL(
    `${env.API_ORIGIN.replace(/\/+$/, "")}${url.pathname.slice(API_PREFIX.length) || "/"}${url.search}`,
  );

  const headers = new Headers(request.headers);
  // Keep the browser's Origin, Referer and Sec-Fetch-* headers. The backend's
  // cross-site check rejects anything that is neither same-origin nor an
  // explicitly trusted web origin, so those headers are evidence it needs,
  // not noise to launder. `host` is rewritten from the target URL by fetch().
  headers.delete("host");
  // Peer-address headers describe the visitor, not a peer the backend may
  // trust. Forwarding a client-controlled X-Forwarded-For would let a caller
  // claim to be loopback, so these stay removed.
  for (const name of ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"]) {
    headers.delete(name);
  }
  headers.set(PROXY_MARKER, "1");

  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  try {
    return await fetch(target, init);
  } catch {
    return new Response(JSON.stringify({ detail: "Backend is unreachable" }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}
