import { Link } from "react-router";
import { ArrowRight, Compass, FileQuestion } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { usePageMeta } from "@/hooks/usePageMeta";

/**
 * 404. A wrong address should say so plainly and offer the two places a
 * visitor was most likely heading, rather than bounce silently to the home
 * page and hide the fact that the link was wrong.
 */
export function NotFound() {
  const { t } = useTranslation();
  usePageMeta("Page not found", "This address does not exist in Omega AI.", { noindex: true });

  const routes = [
    { to: "/", icon: Compass, label: "Home", hint: "What the desk is and who it is for" },
    { to: "/agent/chat", icon: ArrowRight, label: "Open the workspace", hint: "Ask a question and run a backtest" },
    { to: "/agent/charts", icon: FileQuestion, label: "Charts", hint: "Open a market workspace" },
  ];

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
        <div className="mx-auto w-full max-w-3xl px-5 py-24 sm:px-8 md:py-32">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint">404</p>
          <h1 className="mt-5 font-serif text-[clamp(34px,5vw,60px)] font-normal leading-[1.02] tracking-[-0.045em]">
            This page is not here.
          </h1>
          <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-landing-soft">
            The address you followed does not match anything in the app. It may have moved, or the
            link that sent you here may be out of date. These three are a good way back in.
          </p>

          <ul className="mt-10 grid gap-3">
            {routes.map(({ to, icon: Icon, label, hint }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="landing-panel landing-hover flex items-center gap-4 rounded-2xl p-4"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-landing-line text-landing-muted">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-landing-fg">{label}</span>
                    <span className="block text-[13.5px] text-landing-muted">{hint}</span>
                  </span>
                  <ArrowRight className="ms-auto h-4 w-4 shrink-0 text-landing-faint rtl:flip-x" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
