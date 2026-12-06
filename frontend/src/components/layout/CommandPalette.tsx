import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useNavigate } from "react-router";
import {
  BarChart3,
  Bot,
  CornerDownLeft,
  MessageSquare,
  Search,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSessionsStore } from "@/stores/sessions";
import { SYMBOL_CATALOG } from "@/components/charts/symbols";
import { NAVIGATION_GROUPS } from "./navigation";

interface CommandEntry {
  id: string;
  label: string;
  hint: string;
  group: "navigate" | "sessions" | "symbols";
  icon: LucideIcon;
  to: string;
  keywords: string;
}

const NAV_ICON_OVERRIDES: Record<string, LucideIcon> = {
  agent: Bot,
  charts: BarChart3,
};

function commandEntries(
  t: TFunction,
  sessions: { session_id: string; title?: string | null }[],
  query: string,
): CommandEntry[] {
  const nav = NAVIGATION_GROUPS.flatMap((group) => group.items.map((item) => {
    const label = t(`layout.${item.id}`);
    const groupLabel = t(`navigation.groups.${group.id}`);
    return {
      id: `nav-${item.id}`,
      label,
      hint: groupLabel,
      group: "navigate" as const,
      icon: NAV_ICON_OVERRIDES[item.id] ?? item.icon,
      to: item.to,
      keywords: `${label} ${groupLabel} ${t(`navigation.descriptions.${item.id}`)}`.toLowerCase(),
    };
  }));

  const recent = sessions.slice(0, 5).map((session) => {
    const label = session.title?.trim() || t("layout.newConversation");
    return {
      id: `session-${session.session_id}`,
      label,
      hint: t("layout.sessions"),
      group: "sessions" as const,
      icon: MessageSquare,
      to: `/agent/chat?session=${encodeURIComponent(session.session_id)}`,
      keywords: label.toLowerCase(),
    };
  });

  const needle = query.trim().toLowerCase();
  if (!needle) return [...nav, ...recent];

  const symbols = SYMBOL_CATALOG
    .filter((symbol) => `${symbol.ticker} ${symbol.description} ${symbol.type} ${symbol.prefix ?? ""}`.toLowerCase().includes(needle))
    .slice(0, 8)
    .map((symbol) => ({
      id: `symbol-${symbol.ticker}`,
      label: symbol.prefix ? `${symbol.prefix}:${symbol.ticker}` : symbol.ticker,
      hint: symbol.description ?? "",
      group: "symbols" as const,
      icon: BarChart3,
      to: `/charts?symbol=${encodeURIComponent(symbol.ticker)}&interval=1H`,
      keywords: `${symbol.ticker} ${symbol.description} ${symbol.type}`.toLowerCase(),
    }));

  return [...nav, ...recent, ...symbols].filter((entry) => entry.keywords.includes(needle));
}

/**
 * The desk's keyboard surface. Cmd/Ctrl+K opens it from anywhere, and the
 * same index reaches routes, recent sessions, and the instrument catalog.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sessions = useSessionsStore((state) => state.sessions);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const resultsId = useId();

  const entries = useMemo(() => commandEntries(t, sessions, query), [query, sessions, t]);
  const active = entries[activeIndex];

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setQuery("");
    setActiveIndex(0);
    const focus = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focus);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !active) return;
    const option = document.getElementById(`command-option-${active.id}`);
    if (typeof option?.scrollIntoView === "function") option.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const close = () => {
    onClose();
  };

  const choose = (entry: CommandEntry | undefined) => {
    if (!entry) return;
    onClose();
    navigate(entry.to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (entries.length === 0 ? 0 : (index + 1) % entries.length));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (entries.length === 0 ? 0 : (index - 1 + entries.length) % entries.length));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = document.querySelectorAll<HTMLElement>(
      `[data-command-dialog] input, [data-command-dialog] button, [data-command-dialog] a, [data-command-dialog] [tabindex]:not([tabindex="-1"])`,
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    }
  };

  const sections = (["navigate", "sessions", "symbols"] as const)
    .map((group) => ({ group, items: entries.filter((entry) => entry.group === group) }))
    .filter((section) => section.items.length > 0);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-start justify-center bg-black/70 px-3 pt-[10vh] backdrop-blur-sm sm:px-6 sm:pt-[16vh]"
      onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        data-command-dialog
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex max-h-[min(32rem,72vh)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
      >
        <h2 id={titleId} className="sr-only">{t("command.title")}</h2>
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3 focus-within:ring-2 focus-within:ring-ring/50">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("command.placeholder")}
            aria-label={t("command.placeholder")}
            role="combobox"
            aria-expanded
            aria-controls={resultsId}
            aria-activedescendant={active ? `command-option-${active.id}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border border-border/80 bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">Esc</kbd>
        </div>

        <div id={resultsId} role="listbox" aria-label={t("command.results")} className="min-h-0 flex-1 overflow-y-auto p-2">
          {sections.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <Search className="mx-auto size-5 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">{t("command.noResults")}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t("command.noResultsHint")}</p>
            </div>
          ) : sections.map((section) => (
            <div key={section.group} role="group" aria-label={t(`command.sections.${section.group}`)} className="pb-1">
              <p className="px-2 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">
                {t(`command.sections.${section.group}`)}
              </p>
              {section.items.map((entry) => {
                const index = entries.indexOf(entry);
                const selected = index === activeIndex;
                const Icon = entry.icon;
                return (
                  <div
                    key={entry.id}
                    id={`command-option-${entry.id}`}
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    onMouseMove={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(entry)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors",
                      selected ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <span className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-md border",
                      selected ? "border-brand/30 bg-brand/10 text-brand" : "border-border/60 bg-background/40 text-muted-foreground",
                    )}>
                      <Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{entry.label}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{entry.hint}</span>
                    </span>
                    {selected && <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span>{t("command.footerHint")}</span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-border/80 bg-muted px-1.5 py-0.5 font-mono text-[10px]">↑↓</kbd>
            <span>{t("command.navigateHint")}</span>
            <kbd className="rounded border border-border/80 bg-muted px-1.5 py-0.5 font-mono text-[10px]">↵</kbd>
            <span>{t("command.openHint")}</span>
          </span>
        </div>
      </section>
    </div>,
    document.body,
  );
}
