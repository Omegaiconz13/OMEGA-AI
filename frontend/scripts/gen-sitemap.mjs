/**
 * Writes robots.txt and sitemap.xml into public/, for the origin in site-origin.mjs.
 *
 * Both files are committed with the production origin. Without SITE_URL this
 * script would rewrite them to the loopback preview origin, so a local
 * `npm run build` would silently dirty a file that is meant to ship. It leaves
 * them untouched in that case and says so.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveSiteOrigin } from "./site-origin.mjs";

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

function crawlerFiles(origin) {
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

  return { robots, sitemap };
}

const { origin, configured } = resolveSiteOrigin({ warnOnMissing: true });
if (!configured) {
  console.warn("Leaving the committed robots.txt and sitemap.xml untouched.");
} else {
  const publicDir = resolve(import.meta.dirname, "..", "public");
  const { robots, sitemap } = crawlerFiles(origin);
  writeFileSync(resolve(publicDir, "robots.txt"), robots);
  writeFileSync(resolve(publicDir, "sitemap.xml"), sitemap);
  console.log(`robots.txt and sitemap.xml written for ${origin}`);
}
