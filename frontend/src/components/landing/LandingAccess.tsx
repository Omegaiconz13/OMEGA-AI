import { FlaskConical, KeyRound, Scale } from "lucide-react";
import { useTranslation } from "react-i18next";
import { stagger } from "@/components/landing/LandingMotion";

/**
 * The access band: what it costs and how it stays honest.
 *
 * It takes the slot of the reference landing page's pricing grid. There is no
 * price to show — the desk is MIT licensed — so the cards answer the three
 * questions people actually ask instead: is it really free, whose keys does
 * it use, and can it trade real money.
 */
export function LandingAccess() {
  const { t } = useTranslation();

  const modes = [
    {
      icon: Scale,
      title: t("landing.access1Title"),
      body: t("landing.access1Body"),
    },
    {
      icon: KeyRound,
      title: t("landing.access2Title"),
      body: t("landing.access2Body"),
    },
    {
      icon: FlaskConical,
      title: t("landing.access3Title"),
      body: t("landing.access3Body"),
    },
  ];

  return (
    <section id="access" className="scroll-mt-20 border-b border-landing-line py-16 md:py-24">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <p data-reveal className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint">
          <span className="text-landing-leaf-text">06</span>
          <span aria-hidden className="landing-rule h-px w-8 bg-landing-line-strong" />
          {t("landing.accessEyebrow")}
        </p>
        <h2 data-reveal="mask" style={stagger(1)} className="mt-4 max-w-2xl font-serif text-[clamp(34px,4.2vw,58px)] font-normal leading-[1.01] tracking-[-0.04em]">
          {t("landing.sectionAccess")}
        </h2>
        <p data-reveal style={stagger(2)} className="mt-4 max-w-xl text-[15px] leading-relaxed text-landing-muted">{t("landing.accessNote")}</p>

        <div data-reveal style={stagger(3)} className="mt-12 grid gap-6 border-y border-landing-line py-10 md:grid-cols-[0.9fr_1.1fr] md:items-end">
          <p className="max-w-lg font-serif text-[clamp(30px,4vw,52px)] leading-[1.02] tracking-[-0.035em] text-landing-fg">
            {t("landing.accessPull")}
          </p>
          <p className="max-w-md text-[14.5px] leading-relaxed text-landing-muted md:justify-self-end">
            {t("landing.accessPullBody")}
          </p>
        </div>

        <div data-reveal style={stagger(4)} className="mt-5 grid gap-px overflow-hidden rounded-xl border border-landing-line bg-landing-line md:grid-cols-3">
          {modes.map(({ icon: Icon, title, body }) => (
            <article key={title} className="landing-panel landing-hover flex h-full flex-col rounded-none !border-0 p-7">
              <Icon className="h-5 w-5 text-landing-muted" aria-hidden="true" />
              <h3 className="mt-5 text-[17.5px] font-medium">{title}</h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-landing-muted">{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
