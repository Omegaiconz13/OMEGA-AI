import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { usePageMeta } from "@/hooks/usePageMeta";

/**
 * One place for the browser title and description of every workspace route.
 *
 * These routes need a running backend and are disallowed in robots.txt, so
 * they are marked noindex as well. The landing, legal pages and 404 own their
 * metadata because they render outside this shell.
 */
const PAGES = [
  {
    prefix: "/agent/charts",
    labelKey: "layout.charts",
    description: "Inspect a market with symbols, timeframes, indicators, drawing tools and replay.",
  },
  {
    prefix: "/agent/chat",
    labelKey: "layout.agent",
    description: "Ask a market question, run a backtest and follow the evidence behind the answer.",
  },
  {
    prefix: "/research-artifacts",
    labelKey: "layout.researchArtifacts",
    description: "Keep versioned research conclusions with their evidence and revisions.",
  },
  {
    prefix: "/research-lab",
    labelKey: "layout.researchLab",
    description: "Run walk-forward studies and compare candidate strategies out of sample.",
  },
  {
    prefix: "/paper-trading",
    labelKey: "layout.paperTrading",
    description: "Rehearse orders and track a paper account without sending anything to a broker.",
  },
  {
    prefix: "/history-storage",
    labelKey: "layout.historyStorage",
    description: "Inspect sessions, reports and the local files this workspace keeps.",
  },
  {
    prefix: "/scheduled",
    labelKey: "layout.scheduled",
    description: "Schedule recurring research runs and choose where their results are delivered.",
  },
  {
    prefix: "/portfolio",
    labelKey: "layout.portfolio",
    description: "Review holdings, allocation, risk and rebalance proposals in one place.",
  },
  {
    prefix: "/correlation",
    labelKey: "layout.correlation",
    description: "Compare how markets and assets move together across the selected window.",
  },
  {
    prefix: "/alpha-zoo",
    labelKey: "layout.alphaZoo",
    description: "Benchmark and compare factor alphas across the available universes.",
  },
  {
    prefix: "/options",
    labelKey: "layout.optionsLab",
    description: "Model option payoffs, Greeks and scenario risk before committing capital.",
  },
  {
    prefix: "/reports",
    labelKey: "layout.reports",
    description: "Read saved backtest reports with their metrics, trades and assumptions.",
  },
  {
    prefix: "/journal",
    labelKey: "layout.journal",
    description: "Review the trading journal, decisions and the evidence attached to them.",
  },
  {
    prefix: "/pixel-office",
    labelKey: "layout.pixelOffice",
    description: "Plan and assign research tasks across the office floor without starting execution.",
  },
  {
    prefix: "/compare",
    labelKey: "layout.compare",
    description: "Put two backtests side by side and compare their equity, risk and turnover.",
  },
  {
    prefix: "/runtime",
    labelKey: "layout.runtime",
    description: "Inspect the runtime, broker connection and mandate limits for live operation.",
  },
  {
    prefix: "/settings",
    labelKey: "layout.settings",
    description: "Configure models, data sources, delivery channels, storage and access.",
  },
  {
    prefix: "/runs/",
    labelKey: "layout.runDetail",
    description: "Inspect one research run, its evidence, trades and saved conclusions.",
  },
] as const;

export function WorkspaceMeta() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const page =
    PAGES.find((candidate) => pathname === candidate.prefix || pathname.startsWith(`${candidate.prefix}/`)) ??
    PAGES.find((candidate) => pathname.startsWith(candidate.prefix));

  usePageMeta(
    page ? t(page.labelKey) : t("layout.agent"),
    page?.description ?? "Omega AI's local-first trading research workspace.",
    { noindex: true },
  );

  return null;
}
