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
import { loadEnv } from "vite";

const env = loadEnv("production", process.cwd(), "");
const configuredOrigin =
  process.env.SITE_URL || process.env.VITE_SITE_URL || env.SITE_URL || env.VITE_SITE_URL;
const origin = (configuredOrigin || "http://127.0.0.1:5899").replace(/\/+$/, "");
const isLoopback = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

if (configuredOrigin && !origin.startsWith("https://") && !isLoopback) {
  throw new Error(`SITE_URL must use HTTPS for a public build; received ${origin}`);
}

const indexPath = resolve(import.meta.dirname, "..", "dist", "index.html");
let html = readFileSync(indexPath, "utf8");
const image = `${origin}/images/og.jpg`;

html = html.replaceAll('content="/images/og.jpg"', `content="${image}"`);
html = html.replace(
  '<meta property="og:type" content="website" />',
  `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${origin}/" />`,
);

writeFileSync(indexPath, html);
console.log(`absolute Open Graph image and URL written for ${origin}`);
