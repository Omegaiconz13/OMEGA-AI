/**
 * Make the static social-card URLs absolute in the built index.html.
 *
 * Open Graph requires absolute URLs, but the source file is also used by the
 * dev server and cannot hard-code a production origin. This runs after
 * `vite build` and uses the same SITE_URL as the sitemap. Without SITE_URL it
 * writes the loopback origin so a local preview is still internally valid.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveSiteOrigin } from "./site-origin.mjs";

const { origin } = resolveSiteOrigin();

const indexPath = resolve(import.meta.dirname, "..", "dist", "index.html");
let html = readFileSync(indexPath, "utf8");
const image = `${origin}/images/og.jpg`;
const ogUrlTag = `<meta property="og:url" content="${origin}/" />`;

html = html.replaceAll('content="/images/og.jpg"', `content="${image}"`);
html = html.replace(
  '<meta property="og:type" content="website" />',
  `<meta property="og:type" content="website" />\n    ${ogUrlTag}`,
);

// These are literal replacements against generated HTML. Fail the build rather
// than ship a page whose social card silently points at a relative URL.
if (!html.includes(`content="${image}"`) || !html.includes(ogUrlTag)) {
  throw new Error(
    "built index.html no longer contains the Open Graph tags this step rewrites; update absolutize-meta.mjs",
  );
}

writeFileSync(indexPath, html);
console.log(`absolute Open Graph image and URL written for ${origin}`);
