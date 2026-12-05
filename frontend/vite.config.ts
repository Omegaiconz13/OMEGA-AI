import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const PROXY_PATHS = [
  "/api",
  "/data",
  "/auth",
  "/sessions",
  "/swarm/presets",
  "/swarm/runs",
  "/settings/llm",
  "/settings/data-sources",
  "/settings/custom-providers",
  "/channels",
  "/mandate",
  "/live",
  "/upload",
  "/shadow-reports",
  "/scheduled-runs",
  "/options",
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_API_URL || "http://127.0.0.1:8899";
  const apiProxy = { target: apiTarget, changeOrigin: true };
  const apiProxyWithHtmlFallback = {
    ...apiProxy,
    bypass(req: { headers: { accept?: string } }) {
      if (req.headers.accept?.includes("text/html")) {
        return "/index.html";
      }
    },
  };

  return {
    plugins: [react()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "./src") },
    },
    server: {
      port: 5899,
      proxy: {
        ...Object.fromEntries(PROXY_PATHS.map((p) => [p, apiProxy])),
        // SPA RunDetail page — only the two-segment ``/runs/{id}``
        // form should fall back to ``index.html`` on browser navigation.
        // ``/runs/{id}/code`` and ``/runs/{id}/pine`` are API-only and
        // must keep proxying to the backend even when Accept is text/html.
        "^/runs/[^/]+/?$": apiProxyWithHtmlFallback,
        "/runs": apiProxy,
        "/correlation": apiProxyWithHtmlFallback,
        // /charts is still the API prefix (/charts/meta, /charts/bars); the
        // SPA Charts route lives at /agent/charts, and /charts redirects to
        // it client-side. Browser navigations (Accept: text/html) fall back
        // to index.html; API fetches keep proxying.
        "/charts": apiProxyWithHtmlFallback,
        // /options is both the SPA Options Lab route and an API prefix
        // (/options/payoff, /options/chain) — same dual role as /correlation.
        // Overrides the plain PROXY_PATHS entry above.
        "/options": apiProxyWithHtmlFallback,
        // /journal is both the SPA Journal route and the API prefix
        // (/journal/executions, /journal/entries, /journal/summary) — same
        // dual role as /charts and /options.
        "/journal": apiProxyWithHtmlFallback,
        "^/alpha(?:/|$)": apiProxy,
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id: string) => {
            if (/node_modules\/(react|react-dom|react-router)\//.test(id)) return "vendor-react";
            if (/node_modules\/echarts\//.test(id)) return "vendor-charts";
            if (/node_modules\/@luxalgo\/vela\//.test(id)) return "vendor-vela";
            if (/node_modules\/(@luxalgo\/vela-pinets|pinets)\//.test(id)) return "vendor-vela-pine";
            return undefined;
          },
        },
      },
    },
  };
});
