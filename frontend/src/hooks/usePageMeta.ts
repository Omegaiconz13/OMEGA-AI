import { useEffect } from "react";
import { SITE } from "@/lib/site";

type PageMetaOptions = {
  /** Keep a utility page out of search results (for example the 404). */
  noindex?: boolean;
};

type ManagedAttribute = {
  element: HTMLMetaElement | HTMLLinkElement;
  attribute: "content" | "href";
  previous: string | null;
};

function ensureMeta(name: string, property = false): HTMLMetaElement {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) return existing;
  const element = document.createElement("meta");
  if (property) element.setAttribute("property", name);
  else element.setAttribute("name", name);
  document.head.appendChild(element);
  return element;
}

function ensureCanonical(): HTMLLinkElement {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (existing) return existing;
  const element = document.createElement("link");
  element.rel = "canonical";
  document.head.appendChild(element);
  return element;
}

function track(
  managed: ManagedAttribute[],
  element: HTMLMetaElement | HTMLLinkElement,
  attribute: "content" | "href",
  value: string,
): void {
  managed.push({ element, attribute, previous: element.getAttribute(attribute) });
  element.setAttribute(attribute, value);
}

function absoluteUrl(path: string): string {
  const origin = SITE.url || window.location.origin;
  return `${origin}${path}`;
}

function canonicalPath(): string {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  // /about is an alias for the landing page; one canonical URL, not two.
  return path === "/about" ? "/" : path;
}

/**
 * Per-route document title, description and share-card metadata.
 *
 * The app is client-rendered, so index.html carries the fallback metadata for
 * crawlers that do not run JavaScript. This hook keeps the title, description,
 * canonical URL, Open Graph and Twitter card honest after navigation, and
 * restores what it changed when the route unmounts.
 */
export function usePageMeta(title: string, description?: string, options: PageMetaOptions = {}): void {
  useEffect(() => {
    const managed: ManagedAttribute[] = [];
    const previousTitle = document.title;
    const fullTitle = title
      ? title.includes(SITE.name)
        ? title
        : `${title} — ${SITE.name}`
      : `${SITE.name} — ${SITE.product}`;

    document.title = fullTitle;

    const canonical = ensureCanonical();
    track(managed, canonical, "href", absoluteUrl(canonicalPath()));

    if (description) {
      const descriptionTag = ensureMeta("description");
      track(managed, descriptionTag, "content", description);

      const ogDescription = ensureMeta("og:description", true);
      track(managed, ogDescription, "content", description);

      const twitterDescription = ensureMeta("twitter:description");
      track(managed, twitterDescription, "content", description);
    }

    const ogTitle = ensureMeta("og:title", true);
    track(managed, ogTitle, "content", fullTitle);

    const twitterTitle = ensureMeta("twitter:title");
    track(managed, twitterTitle, "content", fullTitle);

    const ogUrl = ensureMeta("og:url", true);
    track(managed, ogUrl, "content", absoluteUrl(canonicalPath()));

    const ogImage = ensureMeta("og:image", true);
    track(managed, ogImage, "content", absoluteUrl("/images/og.jpg"));

    const twitterImage = ensureMeta("twitter:image");
    track(managed, twitterImage, "content", absoluteUrl("/images/og.jpg"));

    if (options.noindex) {
      const robots = ensureMeta("robots");
      track(managed, robots, "content", "noindex, nofollow");
    }

    return () => {
      document.title = previousTitle;
      for (const { element, attribute, previous } of managed) {
        if (previous === null) element.removeAttribute(attribute);
        else element.setAttribute(attribute, previous);
      }
    };
  }, [title, description, options.noindex]);
}
