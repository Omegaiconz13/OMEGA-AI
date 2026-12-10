import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ArrowLeft, Scale } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CookieConsent } from "@/components/landing/CookieConsent";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { SiteTools } from "@/components/site/SiteTools";
import { SITE } from "@/lib/site";
import { usePageMeta } from "@/hooks/usePageMeta";

/**
 * Shared chrome for the public legal documents: privacy, terms, cookies and
 * refunds. They live outside the workspace shell so they can be read without
 * the app running behind them, and every one carries the same date line and
 * the same "this is not legal advice" note.
 */
export function LegalLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { hash } = useLocation();
  usePageMeta(title, intro);

  // Footer links target sections such as #cookie-settings. React mounts this
  // page after the browser has already handled the initial hash, so scroll once
  // the section exists rather than leaving the visitor at the top.
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hash]);

  return (
    <div className="landing min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-landing-paper focus:px-5 focus:py-2.5 focus:text-sm focus:font-medium focus:text-landing-ink"
      >
        {t("layout.skipToMain")}
      </a>

      <LandingNav />

      <main id="main" className="border-b border-landing-line">
        <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 md:py-24">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 text-[13px] text-landing-muted transition-colors hover:text-landing-fg md:min-h-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:flip-x" aria-hidden="true" />
            Back to home
          </Link>

          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-landing-faint">
            Legal
          </p>
          <h1 className="mt-3 font-serif text-[clamp(32px,4.2vw,52px)] font-normal leading-[1.02] tracking-[-0.045em]">
            {title}
          </h1>
          <p className="mt-5 text-[16px] leading-relaxed text-landing-soft">{intro}</p>

          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 rounded-xl border border-landing-line bg-landing-panel/40 px-4 py-3.5 text-[13px] text-landing-muted">
            <div className="flex flex-col gap-0.5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-landing-faint">
                Effective
              </dt>
              <dd className="tabular-nums">{SITE.legalEffectiveDate}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-landing-faint">
                Last updated
              </dt>
              <dd className="tabular-nums">{SITE.legalUpdatedDate}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-landing-faint">
                Applies to
              </dt>
              <dd>
                {SITE.name} {SITE.version}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-landing-faint">
                Licence
              </dt>
              <dd>{SITE.license}</dd>
            </div>
          </dl>

          <aside
            className="mt-8 flex gap-3 rounded-2xl border border-landing-line-strong bg-landing-panel/60 p-4 text-[13.5px] leading-relaxed text-landing-muted"
            aria-label="Notice"
          >
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-landing-leaf-text" aria-hidden="true" />
            <p>
              This document is written in plain language and describes what this software
              actually does. It is not legal advice, and it is provided in English only — any
              translation is unofficial. If you deploy this software for a business, have a
              qualified lawyer in your jurisdiction review it before you rely on it.
            </p>
          </aside>

          <article className="legal-prose mt-10 space-y-4 text-[15px] leading-[1.7] text-landing-soft">
            {children}
          </article>
        </div>
      </main>

      <LandingFooter />
      <CookieConsent />
      <SiteTools />
    </div>
  );
}

/** A titled section, so every legal document shares one heading structure. */
export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="scroll-mt-24">
      <h2 id={id} className="mt-10 font-serif text-[20px] font-normal tracking-[-0.02em] text-landing-fg">
        {title}
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}
