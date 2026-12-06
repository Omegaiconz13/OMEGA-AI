/**
 * Writes robots.txt and sitemap.xml into public/.
 *
 * A sitemap requires absolute URLs, and this project does not have a public
 * domain of its own — it runs on the machine it is installed on. Rather than
 * invent a domain, the origin comes from SITE_URL at build time and falls back
 * to the local dev origin. Set SITE_URL when you deploy a public copy:
 *
 *   SITE_URL=https://your-domain.example npm run sitemap
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";

const env = loadEnv("production", process.cwd(), "");
const configuredOrigin =
  process.env.SITE_URL || process.env.VITE_SITE_URL || env.SITE_URL || env.VITE_SITE_URL;
const origin = (configuredOrigin || "http://127.0.0.1:5899").replace(/\/+$/, "");
const isLoopback = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

if (configuredOrigin && !origin.startsWith("https://") && !isLoopback) {
  throw new Error(`SITE_URL must use HTTPS for a public build; received ${origin}`);
}
if (!configuredOrigin) {
  console.warn(
    "SITE_URL is not set; writing the local preview origin. Set SITE_URL=https://your-domain.example before a public build.",
  );
}

// Only the public marketing and legal pages belong in a sitemap. The workspace
// routes are private local screens: they need a running backend to mean
// anything, so they are disallowed rather than indexed.
const PUBLIC_PAGES = [
  { path: "/", priority: "1.0", changefreq: "monthly" },
  // /about is an alias of /; keeping both in the sitemap would ask search
  // engines to index the same page at two addresses.
  { path: "/privacy", priority: "0.3", changefreq: "yearly" },
  { path: "/terms", priority: "0.3", changefreq: "yearly" },
  { path: "/cookies", priority: "0.3", changefreq: "yearly" },
  { path: "/refunds", priority: "0.3", changefreq: "yearly" },
];

const PRIVATE_PATHS = [
  "/agent",
  "/charts",
  "/reports",
  "/research-artifacts",
  "/research-lab",
  "/paper-trading",
  "/portfolio",
  "/journal",
  "/settings",
  "/history-storage",
  "/correlation",
  "/options",
  "/alpha-zoo",
  "/compare",
  "/runs/",
  "/runtime",
  "/scheduled",
];

const lastmod = new Date().toISOString().slice(0, 10);

const robots = [
  "# Public marketing and legal pages are indexable; the workspace is not.",
  "User-agent: *",
  "Allow: /$",
  ...PUBLIC_PAGES.filter((page) => page.path !== "/").map((page) => `Allow: ${page.path}`),
  ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
  "",
  `Sitemap: ${origin}/sitemap.xml`,
  "",
].join("\n");

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map(
  (page) => `  <url>
    <loc>${origin}${page.path}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`,
).join("\n")}
</urlset>
`;

const publicDir = resolve(import.meta.dirname, "..", "public");
writeFileSync(resolve(publicDir, "robots.txt"), robots);
writeFileSync(resolve(publicDir, "sitemap.xml"), sitemap);
console.log(`robots.txt and sitemap.xml written for ${origin}`);
