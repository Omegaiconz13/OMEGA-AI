import './i18n';
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { consumePairingHash } from "./lib/apiAuth";
import { registerPwa } from "./lib/pwa";
import { router } from "./router";
import "highlight.js/styles/github-dark-dimmed.min.css";
import "./index.css";

// A phone pairing QR stores its key in the URL fragment before React starts
// issuing API requests, then removes the fragment from the address bar.
consumePairingHash();
registerPwa();

const prefetchMiniEquityChart = () => {
  void import("@/components/charts/MiniEquityChart");
};

// The marketing and legal pages have no equity chart. Prefetching the chart
// bundle there costs ~247 KB of JavaScript for no benefit; keep the idle
// prefetch for the workspace, where run cards actually use it.
const publicRoutes = new Set(["/", "/about", "/privacy", "/terms", "/cookies", "/refunds"]);
const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
const isPublicRoute = publicRoutes.has(pathname);

const idleWindow = window as Window & {
  requestIdleCallback?: (
    callback: IdleRequestCallback,
    options?: IdleRequestOptions,
  ) => number;
};

if (!isPublicRoute) {
  if (typeof idleWindow.requestIdleCallback === "function") {
    idleWindow.requestIdleCallback(prefetchMiniEquityChart, { timeout: 2000 });
  } else {
    window.setTimeout(prefetchMiniEquityChart, 0);
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <RouterProvider router={router} />
      <Toaster position="bottom-right" richColors closeButton duration={3500} />
    </ErrorBoundary>
  </StrictMode>
);
