import { ArrowRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";

/**
 * Above-the-fold: the promise, with the desk photograph masked on the right.
 */
export function LandingHero() {
  const { t } = useTranslation();

  return (
    <section className="relative isolate overflow-hidden border-b border-landing-line" aria-labelledby="landing-hero-title">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_72%_24%,#111d15_0%,#07100a_46%,#050906_82%)]" />
      {/* Monitors photograph: ambient texture for the lower half of the hero,
          under the hooded robot, scrimmed so the copy stays legible. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <img
          src="/images/hero.jpg"
          alt=""
          loading="eager"
          className="absolute inset-x-0 bottom-0 h-[58%] w-full object-cover object-center opacity-70 [mask-image:linear-gradient(to_top,#000_28%,transparent_100%)]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(5_9_6/0.92)_0%,rgb(5_9_6/0.66)_55%,rgb(5_9_6/0.4)_100%)]" />
      </div>
      {/* Desk photograph: masked ambient on the right with a scrim that
          keeps the copy legible. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden lg:block">
        <img
          src="/images/template-hero.webp"
          alt=""
          loading="eager"
          className="absolute right-0 top-0 h-full w-auto max-w-none object-cover object-top [mask-image:radial-gradient(ellipse_60%_78%_at_62%_42%,#000_60%,transparent_100%)]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#050906_0%,rgb(5_9_6/0.95)_30%,rgb(5_9_6/0.6)_52%,rgb(5_9_6/0.2)_72%,rgb(5_9_6/0.45)_100%)]" />
      </div>

      <div className="mx-auto grid w-full max-w-7xl items-center gap-16 px-5 pb-24 pt-20 sm:px-8 sm:pt-24 lg:grid-cols-[1.06fr_0.94fr] lg:pb-32 lg:pt-28">
        <div className="animate-landing-rise">
          <p className="text-[13px] text-landing-muted">{t("landing.eyebrow")}</p>

          <h1 id="landing-hero-title" className="mt-6 text-[clamp(46px,6vw,84px)] font-normal leading-[0.96] tracking-[-0.06em]">
            <span className="block text-landing-fg">{t("landing.titleTop")}</span>
            <span className="block pb-[0.06em] text-landing-leaf-text">{t("landing.titleBottom")}</span>
          </h1>

          <p className="mt-7 max-w-[470px] text-[17px] leading-[1.5] tracking-[-0.01em] text-landing-soft">
            {t("landing.lede")}
          </p>

          <div className="mt-9">
            <Link to="/agent/chat" className="landing-btn landing-btn-signal h-12 px-7 text-[15px] font-semibold">
              {t("landing.openWorkspace")}
              <ArrowRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
            </Link>
          </div>

          <p className="mt-8 flex max-w-[420px] items-start gap-2.5 text-[13.5px] leading-relaxed text-landing-faint">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-landing-muted" aria-hidden="true" />
            {t("landing.localNote")}
          </p>

          {/* Small-screen figure: the desk photo sits below the copy, like the
              reference landing, instead of being cropped by a side mask. A
              slow drift keeps it alive without shouting. */}
          <img
            aria-hidden="true"
            src="/images/template-hero.webp"
            alt=""
            loading="eager"
            className="animate-landing-drift mx-auto mt-10 h-auto w-full max-w-[560px] object-cover [mask-image:radial-gradient(ellipse_58%_52%_at_50%_45%,#000_55%,transparent_100%)] lg:hidden"
          />
        </div>
      </div>
    </section>
  );
}
