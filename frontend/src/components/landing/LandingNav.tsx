import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/components/common/BrandMark";
import { cn } from "@/lib/utils";

/**
 * Sticky top bar for the marketing page. Over the hero it stays translucent so
 * the glow shows through; once the page scrolls it reads as a solid strip.
 */
export function LandingNav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const links = [
    { href: "#features", label: t("landing.navFeatures") },
    { href: "#how-it-works", label: t("landing.navHow") },
    { href: "#audience", label: t("landing.navAudience") },
    { href: "#access", label: t("landing.navAccess") },
    { href: "#faq", label: t("landing.navFaq") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-landing-line bg-landing-bg">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60">
          <BrandMark className="h-7 w-7" />
          <span className="text-[17px] font-medium tracking-[-0.035em] text-landing-fg">Omega AI</span>
        </Link>

        <nav aria-label={t("landing.navLabel")} className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="landing-navlink text-[14px] text-landing-soft transition-colors hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60 focus-visible:ring-offset-2 focus-visible:ring-offset-landing-bg rounded-sm"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/agent/chat"
            className="landing-btn landing-btn-signal h-9 px-4 text-[13.5px] font-medium"
          >
            {t("landing.openWorkspace")}
            <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
          </Link>
          <button
            type="button"
            aria-label={open ? t("navigation.close") : t("navigation.menu")}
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
        className={cn("overflow-hidden border-t border-landing-line md:hidden", open ? "block" : "hidden")}
      >
        <nav aria-label={t("landing.navLabel")} className="flex flex-col gap-1 px-5 py-4">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 text-[15px] text-landing-soft transition-colors hover:bg-white/5 hover:text-landing-fg"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
