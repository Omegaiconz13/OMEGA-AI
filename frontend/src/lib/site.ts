/**
 * Facts the public pages state about this project. One place, so a legal page
 * and the footer can never disagree about who operates the software, where it
 * lives, or which licence it ships under.
 *
 * Everything here is verifiable from the repository itself (LICENSE, package
 * metadata). Do not add a company name, postal address, phone number or email
 * that does not exist: an invented business detail is worse than none.
 */

/** The project this fork is built on. Attribution is not a support channel. */
const UPSTREAM = {
  name: "Vibe-Trading",
  repository: "https://github.com/HKUDS/Vibe-Trading",
  docs: "https://vibetrading.wiki/docs/",
} as const;

/** Omega AI's own public home; overridable for a renamed fork or mirror. */
const FORK_REPOSITORY = "https://github.com/Omegaiconz13/Vibe-Trading";

const configuredRepository =
  import.meta.env.VITE_REPOSITORY_URL?.trim().replace(/\/+$/, "") || FORK_REPOSITORY;
const configuredSupport =
  import.meta.env.VITE_SUPPORT_URL?.trim().replace(/\/+$/, "") ||
  `${configuredRepository}/issues`;
const configuredUrl = import.meta.env.VITE_SITE_URL?.trim().replace(/\/+$/, "") || "";

export const SITE = {
  name: "Omega AI",
  /** Used in the `Omega AI — …` document-title fallback. */
  product: "financial agent team",
  /** Public origin, when one is configured. Empty means use the current origin. */
  url: configuredUrl,
  version: "0.1.20",
  upstream: UPSTREAM,
  repository: configuredRepository,
  support: configuredSupport,
  /** True while support still resolves to the upstream tracker. */
  sourceIsUpstream: configuredRepository === UPSTREAM.repository,
  license: "MIT",
  licenseYear: 2026,
  /** Legal text was authored on this date; bump when the substance changes. */
  legalEffectiveDate: "5 December 2026",
  /** Last editorial review of the legal documents. */
  legalUpdatedDate: "6 December 2026",
} as const;

/** The current year, so a copyright line never goes stale. */
export function copyrightLine(): string {
  const year = new Date().getFullYear();
  const span = year > SITE.licenseYear ? `${SITE.licenseYear}–${year}` : `${year}`;
  return `© ${span} Omega AI contributors`;
}
