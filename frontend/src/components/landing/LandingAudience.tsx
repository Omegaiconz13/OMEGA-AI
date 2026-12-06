import { Code2, TrendingUp, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Reveal } from "@/components/landing/Reveal";

/**
 * The audience band: who the desk is built for, and what each of them
 * actually does with it.
 *
 * It takes the slot of the reference landing page's testimonial grid, but it
 * describes workflows instead of quoting customers: this project is open
 * source and has no customer roster to quote, and inventing one would be
 * fiction dressed as a testimonial.
 */
export function LandingAudience() {
  const { t } = useTranslation();

  const roles = [
    {
      icon: TrendingUp,
      title: t("landing.audience1Title"),
      body: t("landing.audience1Body"),
    },
    {
      icon: Code2,
      title: t("landing.audience2Title"),
      body: t("landing.audience2Body"),
    },
    {
      icon: Users,
      title: t("landing.audience3Title"),
      body: t("landing.audience3Body"),
    },
  ];

  return (
    <section id="audience" className="scroll-mt-20 border-b border-landing-line py-24 md:py-32">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <Reveal>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint">05 / {t("landing.audienceEyebrow")}</p>
            <h2 className="mt-4 max-w-2xl font-serif text-[clamp(34px,4.2vw,58px)] font-normal leading-[1.01] tracking-[-0.04em]">
              {t("landing.sectionAudience")}
            </h2>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-landing-line bg-landing-line md:grid-cols-3">
          {roles.map(({ icon: Icon, title, body }, index) => (
            <Reveal key={title} delay={index * 80}>
              <article className="landing-panel landing-hover flex h-full flex-col rounded-none !border-0 p-7">
                <Icon className="h-5 w-5 text-landing-muted" aria-hidden="true" />
                <h3 className="mt-5 text-[17.5px] font-medium">{title}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-landing-muted">{body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
