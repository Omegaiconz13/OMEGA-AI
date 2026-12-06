import type { TFunction } from "i18next";

export type SiteSearchGroup = "Pages" | "FAQ" | "Legal";

export type SiteSearchItem = {
  id: string;
  title: string;
  description: string;
  group: SiteSearchGroup;
  to: string;
  keywords?: string;
};

const FAQ_ITEMS = [
  ["landing.faqQ1", "landing.faqA1"],
  ["landing.faqQ2", "landing.faqA2"],
  ["landing.faqQ3", "landing.faqA3"],
  ["landing.faqQ4", "landing.faqA4"],
] as const;

/**
 * One static index for every public page. Keeping it here means search cannot
 * get out of step with the navigation: sections, policies and FAQ answers all
 * point at the real anchors the page renders.
 */
export function buildSiteSearchIndex(t: TFunction): SiteSearchItem[] {
  const pages: SiteSearchItem[] = [
    {
      id: "home",
      title: "Home",
      description: "The public landing page for Omega AI.",
      group: "Pages",
      to: "/",
      keywords: "landing overview start omega ai",
    },
    {
      id: "features",
      title: t("landing.sectionFeatures"),
      description: t("landing.featuresEyebrow"),
      group: "Pages",
      to: "/#features",
      keywords: "features research teams quant lab trading portfolio charts",
    },
    {
      id: "how-it-works",
      title: t("home.howItWorksTitle"),
      description: t("landing.howEyebrow"),
      group: "Pages",
      to: "/#how-it-works",
      keywords: "how plan ground execute validate revisit workflow",
    },
    {
      id: "principles",
      title: "Operating principles",
      description: "Source first, human in command, built for your browser.",
      group: "Pages",
      to: "/#principles",
      keywords: "principles source human approval browser privacy",
    },
    {
      id: "market",
      title: t("landing.marketTitle"),
      description: t("landing.marketBody"),
      group: "Pages",
      to: "/#market",
      keywords: "market chart tradingview quotes live tape",
    },
    {
      id: "audience",
      title: t("landing.sectionAudience"),
      description: t("landing.audienceEyebrow"),
      group: "Pages",
      to: "/#audience",
      keywords: "audience swing trader quant developer research desk",
    },
    {
      id: "access",
      title: t("landing.sectionAccess"),
      description: t("landing.accessNote"),
      group: "Pages",
      to: "/#access",
      keywords: "access free open source mit license keys paper trading pricing",
    },
    {
      id: "faq",
      title: t("landing.sectionFaq"),
      description: t("landing.faqEyebrow"),
      group: "FAQ",
      to: "/#faq",
      keywords: "faq questions answers help",
    },
    {
      id: "about",
      title: "About Omega AI",
      description: "What the desk is, how it is licensed, and who it is for.",
      group: "Pages",
      to: "/about",
      keywords: "about project license open source",
    },
  ];

  const faq: SiteSearchItem[] = FAQ_ITEMS.map(([question, answer], index) => ({
    id: `faq-${index + 1}`,
    title: t(question),
    description: t(answer),
    group: "FAQ",
    to: `/#faq-${index + 1}`,
    keywords: "answer faq support",
  }));

  const legal: SiteSearchItem[] = [
    {
      id: "privacy",
      title: "Privacy policy",
      description: "What Omega AI stores, what stays in your browser, and which third parties are contacted.",
      group: "Legal",
      to: "/privacy",
      keywords: "privacy data browser cookies tradingview",
    },
    {
      id: "terms",
      title: "Terms of service",
      description: "The terms for using the Omega AI software and public site.",
      group: "Legal",
      to: "/terms",
      keywords: "terms licence liability use",
    },
    {
      id: "cookies",
      title: "Cookie policy",
      description: "The cookie choice, TradingView market widgets, and essential storage.",
      group: "Legal",
      to: "/cookies",
      keywords: "cookies consent tradingview storage settings",
    },
    {
      id: "refunds",
      title: "Refund policy",
      description: "The project is open source and has no paid subscription to refund.",
      group: "Legal",
      to: "/refunds",
      keywords: "refund payment subscription free",
    },
  ];

  return [...pages, ...faq, ...legal];
}
