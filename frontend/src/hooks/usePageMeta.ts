import { useEffect } from "react";
import { SITE } from "@/lib/site";

/**
 * Per-route document title and meta description.
 *
 * The app is a client-rendered single page, so the description in index.html
 * is the only one a crawler sees without JavaScript; setting it here keeps
 * every route honest for the tools that do run scripts, and keeps a shared
 * link from showing the wrong page.
 */
export function usePageMeta(title: string, description?: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} — ${SITE.name}` : `${SITE.name} — ${SITE.product}`;

    let tag: HTMLMetaElement | null = null;
    let previousDescription: string | null = null;
    if (description) {
      tag = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!tag) {
        tag = document.createElement("meta");
        tag.name = "description";
        document.head.appendChild(tag);
      }
      previousDescription = tag.content;
      tag.content = description;
    }

    return () => {
      document.title = previous;
      if (tag && previousDescription !== null) tag.content = previousDescription;
    };
  }, [title, description]);
}
