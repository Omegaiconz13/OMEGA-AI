import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/components/common/BrandMark";
import { CopyLinkButton } from "@/components/landing/CopyLinkButton";
import { copyrightLine, SITE } from "@/lib/site";

const WORKSPACE_LINKS = [
  { to: "/agent/chat", key: "layout.agent" },
  { to: "/agent/charts", key: "layout.charts" },
  { to: "/reports", key: "layout.reports" },
  { to: "/research-lab", key: "layout.researchLab" },
] as const;

const EXPLORE_LINKS = [
  { to: "/options", key: "layout.optionsLab" },
  { to: "/alpha-zoo", key: "layout.alphaZoo" },
  { to: "/correlation", key: "layout.correlation" },
  { to: "/journal", key: "layout.journal" },
] as const;

// The technical report is the paper behind the project (arXiv 2611.24845).
const REPORT = { href: "https://arxiv.org/abs/2611.24845", key: "landing.footerReport" } as const;

// Legal documents are published in English only; a translation is not official,
// so these labels stay in one language rather than drifting per locale.
const LEGAL_LINKS = [
  { to: "/privacy", label: "Privacy policy" },
  { to: "/terms", label: "Terms of service" },
  { to: "/cookies", label: "Cookie policy" },
  { to: "/cookies#cookie-settings", label: "Cookie settings" },
  { to: "/refunds", label: "Refund policy" },
] as const;

export function LandingFooter() {
  const { t } = useTranslation();

  const columns = [
    { id: "workspace", title: t("landing.footerWorkspace"), links: WORKSPACE_LINKS },
    { id: "explore", title: t("landing.footerExplore"), links: EXPLORE_LINKS },
  ];

  return (
    <footer className="border-t border-landing-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" aria-label="Omega AI home" className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7" />
              <span className="text-[17px] font-medium tracking-[-0.035em]">Omega AI</span>
            </Link>
            <p className="mt-4 max-w-xs text-[14.5px] leading-relaxed text-landing-muted">
              {t("landing.footerBlurb")}
            </p>
          </div>

          {columns.map((column) => (
            <nav key={column.id} aria-label={column.title}>
              <h2 className="text-[12.5px] text-landing-faint">{column.title}</h2>
              <ul className="mt-4 grid gap-1">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="inline-flex min-h-11 items-center text-[14.5px] text-landing-soft transition-colors hover:text-landing-fg"
                    >
                      {t(link.key)}
                    </Link>
                  </li>
                ))}
              </ul>
              {column.id === "explore" && (
                <a
                  href={REPORT.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[14.5px] text-landing-soft transition-colors hover:text-landing-fg"
                >
                  {t(REPORT.key)}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </nav>
          ))}

          <nav aria-label="Legal">
            <h2 className="text-[12.5px] text-landing-faint">Legal</h2>
            <ul className="mt-4 grid gap-1">
              {LEGAL_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-9 items-center text-[14.5px] text-landing-soft transition-colors hover:text-landing-fg"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <a
                  href={SITE.repository}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-[14.5px] text-landing-soft transition-colors hover:text-landing-fg"
                >
                  Source
                </a>
              </li>
              <li>
                <a
                  href={SITE.support}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-[14.5px] text-landing-soft transition-colors hover:text-landing-fg"
                >
                  Support
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-landing-line pt-6 text-[12.5px] text-landing-faint">
          <div className="flex flex-wrap items-center gap-3">
            <p>
              {copyrightLine()} · {SITE.license} licence
            </p>
            <CopyLinkButton />
          </div>
          <p className="flex items-center gap-2">
            <span>{t("app.version")}</span>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.luxalgo.com"
              target="_blank"
              rel="noreferrer noopener"
              className="transition-colors hover:text-landing-soft"
            >
              {t("landing.footerBuiltWith")}
            </a>
          </p>
        </div>

        {/* Investment-advice disclaimer: this project is research software and
            must not be mistaken for a licensed adviser. */}
        <p className="mt-4 max-w-3xl text-[12px] leading-relaxed text-landing-faint">
          {SITE.name} is research and backtesting software. It is not investment advice and it is
          not a broker or adviser. Backtest results are simulations on historical data and do not
          predict future performance. Market data may be delayed or inaccurate. You are responsible
          for your own decisions.
        </p>
      </div>
    </footer>
  );
}
