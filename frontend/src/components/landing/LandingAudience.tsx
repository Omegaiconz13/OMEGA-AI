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
            <p className="text-[13px] text-landing-muted">{t("landing.audienceEyebrow")}</p>
            <h2 className="mt-5 max-w-2xl text-[clamp(30px,3.6vw,48px)] font-normal leading-[1.03] tracking-[-0.05em]">
              {t("landing.sectionAudience")}
            </h2>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {roles.map(({ icon: Icon, title, body }, index) => (
            <Reveal key={title} delay={index * 80}>
              <article className="landing-panel landing-hover flex h-full flex-col rounded-2xl p-7">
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
