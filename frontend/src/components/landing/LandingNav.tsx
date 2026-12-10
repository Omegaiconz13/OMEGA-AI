import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Menu, Search, X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/components/common/BrandMark";
import { SiteSearch } from "@/components/site/SiteSearch";
import { cn } from "@/lib/utils";

const NAV_SECTIONS = ["features", "how-it-works", "audience", "access", "faq"] as const;

/**
 * Sticky top bar for the marketing page. Over the hero it stays translucent so
 * the glow shows through; once the page scrolls it reads as a solid strip.
 * A hairline progress bar fills with scroll position where the browser
 * supports scroll-driven animations.
 */
export function LandingNav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const sections = NAV_SECTIONS.map((id) => document.getElementById(id)).filter(
      (section): section is HTMLElement => Boolean(section),
    );
    if (!sections.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const openSearch = useCallback(() => {
    setOpen(false);
    setSearchOpen(true);
  }, []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.closest("input, textarea, select, [contenteditable='true']"));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
        return;
      }
      if (event.key === "/" && !typing && !searchOpen) {
        event.preventDefault();
        openSearch();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openSearch, searchOpen]);

  const links = [
    { href: "#features", label: t("landing.navFeatures") },
    { href: "#how-it-works", label: t("landing.navHow") },
    { href: "#audience", label: t("landing.navAudience") },
    { href: "#access", label: t("landing.navAccess") },
    { href: "#faq", label: t("landing.navFaq") },
  ];

  return (
    <>
      <header
        data-print-hide
        className="landing-nav sticky top-0 z-50 border-b border-landing-line bg-landing-bg"
      >
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-6 px-5 sm:h-16 sm:px-8">
        <Link to="/" aria-label="Omega AI home" className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60">
          <BrandMark className="h-8 w-8 shrink-0" />
          <span className="whitespace-nowrap text-[17px] font-medium tracking-[-0.035em] text-landing-fg">Omega AI</span>
        </Link>

        <nav aria-label={t("landing.navLabel")} className="hidden items-center gap-8 md:flex">
          {links.map((link) => {
            const isActive = active === link.href.slice(1);
            return (
              <a
                key={link.href}
                href={link.href}
                data-active={isActive ? "" : undefined}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "landing-navlink rounded-sm text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60 focus-visible:ring-offset-2 focus-visible:ring-offset-landing-bg",
                  isActive ? "text-landing-fg" : "text-landing-soft hover:text-landing-fg",
                )}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSearch}
            aria-label={t("landing.search", { defaultValue: "Search the site" })}
            aria-keyshortcuts="Control+K Meta+K"
            title={t("landing.search", { defaultValue: "Search the site" })}
            className="landing-btn landing-btn-ghost h-9 w-9 max-sm:!hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <Link
            to="/agent/chat"
            className="landing-btn landing-btn-convert h-9 px-4 text-[13.5px] font-medium max-sm:!hidden"
          >
            {t("landing.openWorkspace")}
            <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
          </Link>
          <button
            type="button"
            aria-label={open ? t("landing.menuClose") : t("landing.menuOpen")}
            aria-expanded={open}
            aria-controls="landing-menu"
            onClick={() => setOpen((value) => !value)}
            className="landing-btn landing-btn-ghost h-11 w-11 md:hidden"
          >
            {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div
        id="landing-menu"
        data-open={open ? "" : undefined}
        inert={!open}
        className={cn("landing-menu md:hidden", open && "border-t border-landing-line")}
      >
        <div className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
          <nav aria-label={t("landing.navLabel")} className="flex flex-col gap-1 px-5 py-4">
            <button
              type="button"
              onClick={openSearch}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[15px] text-landing-soft transition-colors hover:bg-white/5 hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
            >
              <Search className="h-4 w-4 text-landing-muted" aria-hidden="true" />
              {t("landing.search", { defaultValue: "Search the site" })}
            </button>
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 text-[15px] text-landing-soft transition-colors hover:bg-white/5 hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
              >
                {link.label}
              </a>
            ))}
            <Link
              to="/agent/chat"
              onClick={() => setOpen(false)}
              className="landing-btn landing-btn-convert mt-2 h-11 px-4 text-[14px] font-medium"
            >
              {t("landing.openWorkspace")}
              <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
            </Link>
            <Link
              to="/privacy"
              onClick={() => setOpen(false)}
              className="mt-1 flex min-h-11 items-center rounded-lg px-3 text-[13.5px] text-landing-faint transition-colors hover:bg-white/5 hover:text-landing-soft"
            >
              Privacy and terms
            </Link>
          </nav>
        </div>
      </div>
      </header>
      {searchOpen && <SiteSearch onClose={closeSearch} />}
    </>
  );
}
