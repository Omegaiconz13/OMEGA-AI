/** Register the production app-shell service worker after the first paint. */
export function registerPwa(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  const register = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((error) => console.warn("Omega AI service worker registration failed", error));
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}