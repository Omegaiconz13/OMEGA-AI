import { ArrowRight, Bot, History, LineChart, Lock, MessageSquareText, Plus, Search, Sigma, Wallet } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { LandingAccess } from "@/components/landing/LandingAccess";
import { LandingAudience } from "@/components/landing/LandingAudience";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingMarket } from "@/components/landing/LandingMarket";
import { LandingNav } from "@/components/landing/LandingNav";
import { Reveal } from "@/components/landing/Reveal";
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

const STATS = [
  // Counts from the project README: market-data sources, benchmarked alphas,
  // broker connectors and preset research teams.
  { value: "29", label: "landing.statSources" },
  { value: "478", label: "landing.statAlphas" },
  { value: "19", label: "landing.statBrokers" },
  { value: "30", label: "landing.statTeams" },
] as const;

const FAQ = [
  { q: "landing.faqQ1", a: "landing.faqA1" },
  { q: "landing.faqQ2", a: "landing.faqA2" },
  { q: "landing.faqQ3", a: "landing.faqA3" },
  { q: "landing.faqQ4", a: "landing.faqA4" },
] as const;

export function Home() {
  const { t } = useTranslation();
  usePageMeta(
    "Omega AI — Your Personal Trading Agent",
    "One command to empower your agent with comprehensive trading capabilities: market research, backtests, paper portfolios and mandate-limited live trading.",
  );

  return (
    <div className="landing min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-landing-paper focus:px-5 focus:py-2.5 focus:text-sm focus:font-medium focus:text-landing-ink"
      >
        {t("layout.skipToMain")}
      </a>

      <LandingNav />

      <main id="main">
        <LandingHero />

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-b border-landing-line py-20 md:py-28">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <Reveal>
              <p className="text-[13px] text-landing-muted">{t("landing.featuresEyebrow")}</p>
              <h2 className="mt-5 max-w-2xl text-[clamp(30px,3.6vw,48px)] font-normal leading-[1.03] tracking-[-0.05em]">
                {t("landing.sectionFeatures")}
              </h2>
            </Reveal>

            <div className="mt-16 grid gap-5 md:grid-cols-2">
              {FEATURES.map(({ icon: Icon, title, body }, index) => (
                <Reveal key={title} delay={index * 70}>
                  <article className="landing-panel landing-hover h-full rounded-2xl p-7">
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
                </Reveal>
              ))}
            </div>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURE_EXTRAS.map(({ icon: Icon, title, body }, index) => (
                <li key={title}>
                  <Reveal delay={index * 60}>
                    <article className="landing-panel landing-hover h-full rounded-2xl p-5">
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-[18px] w-[18px] shrink-0 text-landing-muted" aria-hidden="true" />
                        <h3 className="text-[15.5px] font-medium">{t(title)}</h3>
                      </span>
                      <p className="mt-2.5 text-[14px] leading-relaxed text-landing-muted">{t(body)}</p>
                    </article>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 border-b border-landing-line bg-landing-night py-20 md:py-28">
          <div className="mx-auto w-full max-w-3xl px-5 sm:px-8">
            <div>
              <Reveal>
                <p className="text-[13px] text-landing-muted">{t("landing.howEyebrow")}</p>
                <h2 className="mt-5 text-[clamp(30px,3.6vw,48px)] font-normal leading-[1.03] tracking-[-0.05em]">
                  {t("home.howItWorksTitle")}
                </h2>
              </Reveal>

              <ol className="mt-10 grid gap-7">
                {FLOWS.map((step, index) => (
                  <Reveal key={step.title} delay={index * 70}>
                    <li className="grid grid-cols-[46px_1fr] gap-5">
                      <span className="font-mono text-[13px] leading-6 text-landing-faint">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="text-[18px] font-medium">{t(step.title)}</h3>
                        <p className="mt-1.5 text-[14.5px] leading-relaxed text-landing-muted">{t(step.body)}</p>
                      </div>
                    </li>
                  </Reveal>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section aria-label={t("landing.sectionStats")} className="border-b border-landing-line py-16 md:py-20">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
              {STATS.map((stat) => (
                <div key={stat.label} className="flex flex-col-reverse border-s border-landing-line-strong ps-5">
                  <dt className="mt-2 text-[14px] leading-snug text-landing-muted">{t(stat.label)}</dt>
                  <dd className="text-[clamp(38px,4.4vw,58px)] font-normal leading-none tracking-[-0.05em] text-landing-fg">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Live market */}
        <LandingMarket />

        {/* Audience */}
        <LandingAudience />

        {/* Access */}
        <LandingAccess />

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-b border-landing-line py-20 md:py-28">
          <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
            <Reveal>
              <p className="text-[13px] text-landing-muted">{t("landing.faqEyebrow")}</p>
              <h2 className="mt-5 text-[clamp(30px,3.6vw,48px)] font-normal leading-[1.03] tracking-[-0.05em]">
                {t("landing.sectionFaq")}
              </h2>
            </Reveal>

            <Reveal delay={80}>
              <dl className="divide-y divide-landing-line border-y border-landing-line">
                {FAQ.map(({ q, a }) => (
                  <details key={q} className="group py-5">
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
              <div className="landing-panel mt-6 flex flex-col gap-3 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-[15.5px] font-medium">{t("landing.faqMoreTitle")}</h3>
                  <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-landing-muted">{t("landing.faqMoreBody")}</p>
                </div>
                <Link to="/agent/chat" className="landing-btn landing-btn-ghost h-11 shrink-0 px-5 text-[14px] md:h-10">
                  <MessageSquareText className="h-4 w-4 text-landing-muted" aria-hidden="true" />
                  {t("landing.faqMoreCta")}
                </Link>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Call to action — a quiet panel; the copy carries it. */}
        <section className="pb-24 pt-8 md:pt-12">
          <Reveal className="mx-auto w-full max-w-6xl px-5 sm:px-8">
            <div className="rounded-[20px] border border-landing-line bg-landing-panel px-7 py-14 sm:px-12 md:py-20">
              <h2 className="max-w-xl text-[clamp(32px,4.2vw,54px)] font-normal leading-[1] tracking-[-0.05em]">
                {t("landing.ctaTitle")}
              </h2>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-landing-soft">
                {t("landing.ctaBody")}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/agent/chat" className="landing-btn landing-btn-signal h-12 px-7 text-[15px] font-semibold">
                  {t("landing.openWorkspace")}
                  <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
                </Link>
                <Link to="/agent/charts" className="landing-btn landing-btn-ghost h-12 px-6 text-[15px]">
                  <LineChart className="h-4 w-4 text-landing-muted" aria-hidden="true" />
                  {t("landing.browseCharts")}
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
