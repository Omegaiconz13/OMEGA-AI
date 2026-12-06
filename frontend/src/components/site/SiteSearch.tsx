import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Search, X } from "lucide-react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { buildSiteSearchIndex, type SiteSearchItem } from "@/lib/siteSearch";
import { cn } from "@/lib/utils";

/**
 * A client-side search for the public site. The index covers the landing
 * sections, legal documents and every FAQ answer; selecting a result navigates
 * to the real anchor, including opening the matching FAQ disclosure.
 */
export function SiteSearch({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const index = useMemo(() => buildSiteSearchIndex(t), [t]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return index.slice(0, 7);
    const scored = index
      .map((item) => {
        const title = item.title.toLowerCase();
        const description = item.description.toLowerCase();
        const keywords = item.keywords?.toLowerCase() ?? "";
        let score = 0;
        if (title === normalized) score += 100;
        if (title.startsWith(normalized)) score += 40;
        if (title.includes(normalized)) score += 20;
        if (keywords.includes(normalized)) score += 8;
        if (description.includes(normalized)) score += 4;
        return { item, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score);
    return scored.map(({ item }) => item).slice(0, 12);
  }, [index, query]);

  useEffect(() => {
    const returnFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      returnFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  const select = (item: SiteSearchItem) => {
    const [pathname, hash] = item.to.split("#");
    navigate({
      pathname: pathname || "/",
      hash: hash ? `#${hash}` : undefined,
    });
    onClose();
    if (!hash) return;
    window.setTimeout(() => {
      const target = document.getElementById(hash);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 180);
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) setActive((value) => (value + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0) setActive((value) => (value - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = results[active];
      if (item) select(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      data-site-dialog
      className="fixed inset-0 z-[95] overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-search-title"
        className="site-dialog mx-auto mt-[7vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-landing-line-strong bg-landing-panel shadow-[0_24px_90px_rgb(0_0_0/0.65)]"
        onKeyDown={onDialogKeyDown}
      >
        <h2 id="site-search-title" className="sr-only">
          {t("site.searchTitle", { defaultValue: "Search Omega AI" })}
        </h2>
        <div className="flex items-center gap-3 border-b border-landing-line px-4 sm:px-5">
          <Search className="h-4 w-4 shrink-0 text-landing-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={t("site.searchPlaceholder", {
              defaultValue: "Search pages, policies and questions",
            })}
            aria-label={t("site.searchLabel", { defaultValue: "Search the site" })}
            aria-controls="site-search-results"
            className="min-h-14 w-full bg-transparent py-3 text-[15px] text-landing-fg placeholder:text-landing-faint focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("site.searchClose", { defaultValue: "Close search" })}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-landing-line text-landing-muted transition-colors hover:border-landing-line-strong hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="sr-only" aria-live="polite">
          {results.length} results
        </p>

        <ul id="site-search-results" className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-10 text-center text-[14px] text-landing-muted">
              {t("site.searchEmpty", {
                defaultValue: "No results. Try a section, policy or question.",
              })}
            </li>
          ) : (
            results.map((item, itemIndex) => (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(itemIndex)}
                  onClick={() => select(item)}
                  data-active={itemIndex === active}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl px-3 py-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60",
                    itemIndex === active
                      ? "bg-white/[0.07] text-landing-fg"
                      : "text-landing-soft hover:bg-white/[0.04] hover:text-landing-fg",
                  )}
                >
                  <span className="mt-0.5 w-14 shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-landing-faint">
                    {item.group}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-medium">{item.title}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-landing-muted">
                      {item.description}
                    </span>
                  </span>
                  <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-landing-faint" aria-hidden="true" />
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-landing-line px-4 py-3 text-[11px] text-landing-faint sm:px-5">
          <span className="hidden sm:inline">↑↓ navigate · Enter open · Esc close</span>
          <span className="sm:hidden">Tap a result</span>
          <span>{t("site.searchHint", { defaultValue: "Search is local to this site." })}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
