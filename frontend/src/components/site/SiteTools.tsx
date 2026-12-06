import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageSquare } from "lucide-react";
import { useLocation } from "react-router";
import { useCookieChoice } from "@/hooks/useCookieChoice";
import { captureUtm } from "@/lib/utm";
import { SiteContact } from "./SiteContact";

/**
 * The floating public-site controls. The contact button sits below the cookie
 * notice; back-to-top waits until the notice is answered so the two never
 * overlap. The scroll bar doubles as a short route-change indicator because
 * this SPA's pages are already in the bundle.
 */
export function SiteTools() {
  const consent = useCookieChoice();
  const { pathname, hash, key } = useLocation();
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const firstRoute = useRef(true);

  useEffect(() => {
    captureUtm();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const next = scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0;
      setProgress(next);
      setShowTop(window.scrollY > 600);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    setRouteLoading(true);
    const timer = window.setTimeout(() => setRouteLoading(false), 420);
    return () => window.clearTimeout(timer);
  }, [pathname, hash, key]);

  return (
    <div data-site-tools data-print-hide>
      <div
        role="progressbar"
        aria-label="Page scroll progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(routeLoading ? 100 : progress)}
        className="fixed inset-x-0 top-0 z-[85] h-0.5 bg-transparent"
      >
        <div
          className="h-full bg-landing-leaf transition-[width] duration-200 ease-out"
          style={{ width: `${routeLoading ? 100 : progress}%` }}
        />
      </div>

      {consent !== null && showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] end-5 z-[65] grid h-11 w-11 place-items-center rounded-full border border-landing-line-strong bg-landing-panel text-landing-soft shadow-[0_12px_40px_rgb(0_0_0/0.45)] transition-colors hover:border-landing-leaf/60 hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        onClick={() => setContactOpen(true)}
        aria-label="Contact support"
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] end-5 z-[65] inline-flex h-12 items-center justify-center gap-2 rounded-full border border-landing-line-strong bg-landing-panel px-4 text-[13px] font-medium text-landing-fg shadow-[0_12px_40px_rgb(0_0_0/0.45)] transition-colors hover:border-landing-leaf/60 hover:bg-landing-panel-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
      >
        <MessageSquare className="h-4 w-4 text-landing-leaf-text" aria-hidden="true" />
        <span className="max-sm:sr-only">Contact</span>
      </button>

      {contactOpen && <SiteContact onClose={() => setContactOpen(false)} />}
    </div>
  );
}
