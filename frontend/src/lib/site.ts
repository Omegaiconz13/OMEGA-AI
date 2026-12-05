/**
 * Facts the public pages state about this project. One place, so a legal page
 * and the footer can never disagree about who operates the software, where it
 * lives, or which licence it ships under.
 *
 * Everything here is verifiable from the repository itself (LICENSE, package
 * metadata). Do not add a company name, postal address, phone number or email
 * that does not exist: an invented business detail is worse than none.
 */
export const SITE = {
  name: "Omega AI",
  product: "Vibe-Trading",
  version: "0.1.20",
  /** Repository and issue tracker are the only real support channels today. */
  repository: "https://github.com/HKUDS/Vibe-Trading",
  support: "https://github.com/HKUDS/Vibe-Trading/issues",
  license: "MIT",
  licenseYear: 2026,
  /** Legal text was authored on this date; bump when the substance changes. */
  legalEffectiveDate: "4 December 2026",
} as const;

/** The current year, so a copyright line never goes stale. */
export function copyrightLine(): string {
  const year = new Date().getFullYear();
  const span = year > SITE.licenseYear ? `${SITE.licenseYear}–${year}` : `${year}`;
  return `© ${span} Vibe-Trading Contributors`;
}
