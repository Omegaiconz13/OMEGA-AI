import { useEffect, type ReactNode } from "react";
import { ArrowRight, Bot, History, LineChart, Lock, MessageSquareText, Plus, Search, Sigma, Wallet } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { CookieConsent } from "@/components/landing/CookieConsent";
import { LandingAccess } from "@/components/landing/LandingAccess";
import { LandingAudience } from "@/components/landing/LandingAudience";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingMarket } from "@/components/landing/LandingMarket";
import { LandingMotion, stagger } from "@/components/landing/LandingMotion";
import { LandingNav } from "@/components/landing/LandingNav";
import { SiteTools } from "@/components/site/SiteTools";
import { usePageMeta } from "@/hooks/usePageMeta";

// The four key-feature desks from the project README: market research,
// research teams, the quant lab and trading & portfolio. Each body is three
// real capabilities, one per line.
const FEATURES = [
  {
    icon: Search,
    title: "landing.featResearchTitle",
    body: "landing.featResearchBody",
  },
  {
    icon: Bot,
    title: "landing.featTeamsTitle",
    body: "landing.featTeamsBody",
  },
  {
    icon: Sigma,
    title: "landing.featQuantTitle",
    body: "landing.featQuantBody",
  },
  {
    icon: Wallet,
    title: "landing.featTradingTitle",
    body: "landing.featTradingBody",
  },
] as const;

const FEATURE_EXTRAS = [
  { icon: History, title: "home.featureReplay", body: "home.featureReplayDesc" },
  { icon: MessageSquareText, title: "landing.extraGroundedTitle", body: "landing.extraGroundedBody" },
  { icon: Lock, title: "landing.extraLocalTitle", body: "landing.extraLocalBody" },
  { icon: LineChart, title: "landing.extraChartsTitle", body: "landing.extraChartsBody" },
] as const;

// The README research workflow: plan, ground, execute, validate, revisit.
const FLOWS = [
  { title: "landing.flow1Title", body: "landing.flow1Body" },
  { title: "landing.flow2Title", body: "landing.flow2Body" },
  { title: "landing.flow3Title", body: "landing.flow3Body" },
  { title: "landing.flow4Title", body: "landing.flow4Body" },
  { title: "landing.flow5Title", body: "landing.flow5Body" },
] as const;

// No customer counts, performance numbers or rankings here. The old band
// repeated upstream README figures that drift, and the "#1" claim belonged to
// another repository. These are the product's operating principles instead.
const PRINCIPLES = [
  { number: "01", title: "landing.principle1Title", body: "landing.principle1Body" },
  { number: "02", title: "landing.principle2Title", body: "landing.principle2Body" },
  { number: "03", title: "landing.principle3Title", body: "landing.principle3Body" },
] as const;

const FAQ = [
  { q: "landing.faqQ1", a: "landing.faqA1" },
  { q: "landing.faqQ2", a: "landing.faqA2" },
  { q: "landing.faqQ3", a: "landing.faqA3" },
  { q: "landing.faqQ4", a: "landing.faqA4" },
] as const;

/** One index rule for every section: mono number, hairline, left aligned. */
function SectionIndex({ number, children }: { number: string; children: ReactNode }) {
  return (
    <p
      data-reveal
      className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint"
    >
      <span className="text-landing-leaf-text">{number}</span>
      <span aria-hidden className="landing-rule h-px w-8 origin-left bg-landing-line-strong" />
      {children}
    </p>
  );
}

export function Home() {
  const { t } = useTranslation();
  const { hash } = useLocation();
  usePageMeta(
    "Your personal trading agent",
    "A web-based trading research desk: ask a market question, run a backtest, inspect the evidence and rehearse a paper trade. Open source under the MIT licence.",
  );

  // Search results deep-link straight into a disclosure; React mounts the page
  // after the browser has handled the hash, so open the item once it exists.
  useEffect(() => {
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    if (!id) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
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
      <LandingMotion />
      <div className="landing-cursor-light" aria-hidden="true" />

      <main id="main">
        <LandingHero />

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-b border-landing-line py-16 md:py-24">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <SectionIndex number="01">{t("landing.featuresEyebrow")}</SectionIndex>
            <h2
              data-reveal="mask"
              style={stagger(1)}
              className="mt-4 max-w-2xl font-serif text-[clamp(34px,4.2vw,58px)] font-normal leading-[1.01] tracking-[-0.04em]"
            >
              {t("landing.sectionFeatures")}
            </h2>

            <div
              data-reveal
              style={stagger(2)}
              className="mt-12 grid gap-px overflow-hidden rounded-xl border border-landing-line bg-landing-line md:grid-cols-2"
            >
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <article key={title} className="landing-panel landing-hover h-full rounded-none !border-0 p-7">
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0 text-landing-muted" aria-hidden="true" />
                    <h3 className="text-[17.5px] font-medium">{t(title)}</h3>
                  </span>
                  <ul className="mt-4 grid gap-2.5">
                    {t(body).split("\n").map((line, lineIndex) => (
                      <li key={lineIndex} className="flex gap-2.5 text-[14.5px] leading-relaxed text-landing-muted">
                        <span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-landing-leaf" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <ul className="mt-5 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURE_EXTRAS.map(({ icon: Icon, title, body }, index) => (
                <li key={title} data-reveal style={stagger(index)} className="h-full">
                  <article className="landing-panel landing-hover flex h-full flex-col rounded-xl p-5">
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-[18px] w-[18px] shrink-0 text-landing-muted" aria-hidden="true" />
                      <h3 className="text-[15.5px] font-medium">{t(title)}</h3>
                    </span>
                    <p className="mt-2.5 text-[14px] leading-relaxed text-landing-muted">{t(body)}</p>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 border-b border-landing-line bg-landing-night py-16 md:py-24">
          <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <SectionIndex number="02">{t("landing.howEyebrow")}</SectionIndex>
              <h2
                data-reveal="mask"
                style={stagger(1)}
                className="mt-4 font-serif text-[clamp(34px,4.2vw,58px)] font-normal leading-[1.01] tracking-[-0.04em]"
              >
                {t("home.howItWorksTitle")}
              </h2>
            </div>

            <ol className="grid gap-7">
              {FLOWS.map((step, index) => (
                <li
                  key={step.title}
                  data-reveal
                  style={stagger(index + 1)}
                  className="grid grid-cols-[46px_1fr] gap-5"
                >
                  <span className="font-mono text-[13px] leading-6 text-landing-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-[18px] font-medium">{t(step.title)}</h3>
                    <p className="mt-1.5 text-[14.5px] leading-relaxed text-landing-muted">{t(step.body)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Principles — replaces the old numeric claims band. */}
        <section id="principles" className="scroll-mt-20 border-b border-landing-line bg-landing-night py-16 md:py-24">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <SectionIndex number="03">Operating principles</SectionIndex>
            <blockquote
              data-reveal
              style={stagger(1)}
              className="mt-6 max-w-4xl font-serif text-[clamp(36px,5vw,70px)] font-normal leading-[0.98] tracking-[-0.04em] text-landing-fg"
            >
              Every number names its source. Every order waits for a person.
            </blockquote>
            <div className="mt-12 grid gap-8 border-t border-landing-line pt-8 md:grid-cols-3">
              {PRINCIPLES.map((principle, index) => (
                <div key={principle.number} data-reveal style={stagger(index + 1)} className="grid gap-3">
                  <span className="font-mono text-[11px] text-landing-leaf-text">{principle.number}</span>
                  <h3 className="text-[17px] font-medium">{t(principle.title)}</h3>
                  <p className="max-w-sm text-[14.5px] leading-relaxed text-landing-muted">{t(principle.body)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live market */}
        <LandingMarket />

        {/* Audience */}
        <LandingAudience />

        {/* Access */}
        <LandingAccess />

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-b border-landing-line py-16 md:py-24">
          <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <SectionIndex number="07">{t("landing.faqEyebrow")}</SectionIndex>
              <h2
                data-reveal="mask"
                style={stagger(1)}
                className="mt-4 font-serif text-[clamp(34px,4.2vw,58px)] font-normal leading-[1.01] tracking-[-0.04em]"
              >
                {t("landing.sectionFaq")}
              </h2>
            </div>

            <div>
              <dl
                data-reveal
                style={stagger(2)}
                className="divide-y divide-landing-line border-y border-landing-line"
              >
                {FAQ.map(({ q, a }, index) => (
                  <details id={`faq-${index + 1}`} key={q} className="group scroll-mt-24 py-5">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-6 rounded-lg text-[16px] font-medium text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/50 [&::-webkit-details-marker]:hidden">
                      {t(q)}
                      <Plus className="h-4 w-4 shrink-0 text-landing-muted transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
                    </summary>
                    <dd className="mt-3 max-w-2xl pe-8 text-[14.5px] leading-relaxed text-landing-muted">{t(a)}</dd>
                  </details>
                ))}
              </dl>
              {/* Ask-the-desk card: the factual answer to "more questions" —
                  the agent itself, grounded in this project's own guides. */}
              <div
                data-reveal
                style={stagger(3)}
                className="landing-panel mt-6 flex flex-col gap-3 rounded-xl p-6 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <h3 className="text-[15.5px] font-medium">{t("landing.faqMoreTitle")}</h3>
                  <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-landing-muted">{t("landing.faqMoreBody")}</p>
                </div>
                <Link to="/agent/chat" className="landing-btn landing-btn-ghost h-11 shrink-0 px-5 text-[14px] md:h-10">
                  <MessageSquareText className="h-4 w-4 text-landing-muted" aria-hidden="true" />
                  {t("landing.faqMoreCta")}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Call to action — a quiet panel; the copy carries it. */}
        <section className="py-12 md:py-16">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <div data-reveal className="rounded-2xl border border-landing-line bg-landing-panel px-7 py-12 sm:px-12 md:py-16">
              <h2
                data-reveal="mask"
                className="max-w-xl font-serif text-[clamp(34px,4.4vw,58px)] font-normal leading-[1] tracking-[-0.04em]"
              >
                {t("landing.ctaTitle")}
              </h2>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-landing-soft">
                {t("landing.ctaBody")}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/agent/chat" className="landing-btn landing-btn-convert h-12 px-7 text-[15px] font-semibold">
                  {t("landing.openWorkspace")}
                  <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
                </Link>
                <Link to="/agent/charts" className="landing-btn landing-btn-ghost h-12 px-6 text-[15px]">
                  <LineChart className="h-4 w-4 text-landing-muted" aria-hidden="true" />
                  {t("landing.browseCharts")}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
      <CookieConsent />
      <SiteTools />
    </div>
  );
}
