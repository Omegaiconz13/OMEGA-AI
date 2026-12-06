/**
 * Freebuff Sites entrypoint for the Omega AI frontend.
 *
 * Static assets stay on Sites. The Python API is reached through /backend,
 * which this Worker proxies to the private HTTPS tunnel in API_ORIGIN. The
 * tunnel URL is a Worker secret, never shipped in the browser bundle.
 */
const API_PREFIX = "/backend";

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
  // The backend trusts its own origin and loopback proxy; the browser origin
  // is the Sites origin, so remove the cross-site markers before forwarding.
  for (const name of [
    "host", "origin", "referer", "cookie",
    "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest",
    "cf-connecting-ip", "x-forwarded-for", "x-real-ip",
  ]) headers.delete(name);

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
