/**
 * The public origin used by the sitemap and the static social tags.
 *
 * A sitemap and Open Graph URLs must be absolute, but the source file is also
 * used by the dev server and cannot hard-code a production origin. This project
 * has no domain of its own — it runs on the machine it is installed on — so the
 * origin comes from SITE_URL at build time and falls back to the local preview
 * origin. Set SITE_URL when you deploy a public copy:
 *
 *   SITE_URL=https://your-domain.example npm run build
 *
 * Both build scripts read the origin from here so the sitemap and the social
 * tags can never disagree about it.
 */
import { loadEnv } from "vite";

const LOOPBACK_ORIGIN = "http://127.0.0.1:5899";
const LOOPBACK_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Resolve the absolute public origin for a build.
 *
 * Args:
 *   warnOnMissing: Write a one-line warning when SITE_URL is unset. The
 *     sitemap script defines public crawler files, so it warns; the social-tag
 *     rewrite is a no-op worth nothing on a local build, so it does not.
 *
 * Returns:
 *   The origin without a trailing slash, and whether it came from configuration
 *   rather than the loopback fallback.
 */
export function resolveSiteOrigin({ warnOnMissing = false } = {}) {
  const env = loadEnv("production", process.cwd(), "");
  const configuredOrigin =
    process.env.SITE_URL || process.env.VITE_SITE_URL || env.SITE_URL || env.VITE_SITE_URL;
  const origin = (configuredOrigin || LOOPBACK_ORIGIN).replace(/\/+$/, "");

  if (configuredOrigin && !origin.startsWith("https://") && !LOOPBACK_PATTERN.test(origin)) {
    throw new Error(`SITE_URL must use HTTPS for a public build; received ${origin}`);
  }
  if (!configuredOrigin && warnOnMissing) {
    console.warn(
      "SITE_URL is not set; writing the local preview origin. Set SITE_URL=https://your-domain.example before a public build.",
    );
  }
  return { origin, configured: Boolean(configuredOrigin) };
}
