import { ArrowRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { AgentCursorAim } from "@/components/common/AgentCursorAim";
import { AgentMascot } from "@/components/common/AgentMascot";

/**
 * Above-the-fold: the promise, with the Omega agent portrait as the right-hand
 * evidence. This is the public landing's one character image; the app shell
 * keeps the compact brand mark.
 */
export function LandingHero() {
  const { t } = useTranslation();

  return (
    <section className="relative isolate overflow-hidden border-b border-landing-line" aria-labelledby="landing-hero-title">
      <AgentCursorAim />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_72%_24%,#111d15_0%,#07100a_46%,#050906_82%)]" />

      <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-5 pb-16 pt-12 sm:gap-14 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.04fr_0.96fr] lg:gap-16 lg:pb-28 lg:pt-24">
        <div className="animate-landing-rise">
          <p className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint">
            <span className="h-px w-8 bg-landing-leaf" aria-hidden="true" />
            {t("landing.eyebrow")}
          </p>

          <h1 id="landing-hero-title" className="mt-5 font-serif text-[clamp(44px,6.4vw,92px)] font-normal leading-[0.92] tracking-[-0.045em] text-balance sm:mt-6">
            <span className="block text-landing-fg">{t("landing.titleTop")}</span>
            <span className="block pb-[0.08em] text-landing-leaf-text">{t("landing.titleBottom")}</span>
          </h1>

          <p className="mt-6 max-w-[500px] text-[16.5px] leading-[1.55] tracking-[-0.01em] text-landing-soft sm:mt-7 sm:text-[17px]">
            {t("landing.lede")}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:items-center">
            <Link to="/agent/chat" className="landing-btn landing-btn-convert h-12 px-7 text-[15px] font-semibold">
              {t("landing.openWorkspace")}
              <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
            </Link>
            <Link to="/agent/charts" className="landing-btn landing-btn-ghost h-12 px-6 text-[15px]">
              {t("landing.browseCharts")}
            </Link>
          </div>

          <p className="mt-8 flex max-w-[440px] items-start gap-2.5 text-[13.5px] leading-relaxed text-landing-faint">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-landing-muted" aria-hidden="true" />
            {t("landing.localNote")}
          </p>
        </div>

        <figure className="relative mx-auto w-full max-w-[480px] lg:mx-0">
          <div className="relative">
            <AgentMascot
              variant="portrait"
              alt="The Omega AI agent: a hooded figure with a glowing green visor, headphones and chest lights."
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 1024px) 480px, 100vw"
              className="aspect-[2/3] w-full object-cover object-center"
            />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-6">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-landing-leaf-text">
                  Omega agent / 01
                </p>
                <p className="mt-1.5 max-w-[260px] text-[13px] leading-snug text-landing-soft">
                  The research agent works in your browser.
                </p>
              </div>
              <span className="hidden h-2.5 w-2.5 shrink-0 rounded-full bg-landing-leaf shadow-[0_0_0_5px_rgb(126_224_104/0.12)] sm:block" aria-hidden="true" />
            </div>
          </div>
          <figcaption className="sr-only">
            The Omega AI agent, a hooded figure with a glowing green visor against a dark green
            background.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
