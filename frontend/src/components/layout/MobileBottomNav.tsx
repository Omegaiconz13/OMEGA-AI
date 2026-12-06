import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  Bot,
  Ellipsis,
  LineChart,
  MessageSquare,
  Plus,
  Search,
  Settings,
  WalletCards,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSessionsStore } from "@/stores/sessions";
import { isNavigationActive, NAVIGATION_GROUPS } from "./navigation";

const ITEMS = [
  { id: "agent", to: "/agent/chat", icon: Bot },
  { id: "charts", to: "/agent/charts", icon: LineChart },
  { id: "portfolio", to: "/portfolio", icon: WalletCards },
  { id: "settings", to: "/settings", icon: Settings },
] as const;

const PRIMARY_IDS = new Set<string>(ITEMS.map((item) => item.id));

/**
 * Phone-sized primary destinations. The desktop rail is hidden at this
 * breakpoint, and the More sheet keeps every remaining destination, search,
 * recent chats and the new-chat action reachable.
 */
export function MobileBottomNav({ onOpenCommand }: { onOpenCommand: () => void }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const sessions = useSessionsStore((state) => state.sessions);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const sheetId = useId();
  const activeSessionId = searchParams.get("session");
  const moreActive = !ITEMS.some(({ to }) => isNavigationActive(to, pathname));

  const closeMore = () => {
    setMoreOpen(false);
    moreButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!moreOpen) return;
    sheetRef.current?.querySelector<HTMLElement>("button, a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMore();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const openSearch = () => {
    setMoreOpen(false);
    onOpenCommand();
  };

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border/70 bg-background/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
          {ITEMS.map(({ id, to, icon: Icon }) => {
            const label = t(`layout.${id}`);
            const active = isNavigationActive(to, pathname);
            return (
              <Link
                key={to}
                to={to}
                title={label}
                aria-label={`${label}: ${t("layout.mainNavigation")}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-14 touch-manipulation flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors",
                  active ? "text-brand" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-3 top-0 h-0.5 rounded-full transition-colors",
                    active ? "bg-brand" : "bg-transparent",
                  )}
                />
                <Icon className="size-5" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
          <button
            ref={moreButtonRef}
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label={t("navigation.groups.more")}
            aria-expanded={moreOpen}
            aria-controls={sheetId}
            className={cn(
              "relative flex min-h-14 touch-manipulation flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors",
              moreActive || moreOpen ? "text-brand" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-x-3 top-0 h-0.5 rounded-full transition-colors",
                moreActive || moreOpen ? "bg-brand" : "bg-transparent",
              )}
            />
            <Ellipsis className="size-5" aria-hidden="true" />
            <span className="truncate">{t("navigation.groups.more")}</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" role="presentation">
          <button
            type="button"
            aria-label={t("navigation.close")}
            onClick={closeMore}
            className="absolute inset-0 bg-black/60"
          />
          <section
            ref={sheetRef}
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label={t("navigation.menu")}
            className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl"
          >
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-medium">{t("navigation.menu")}</h2>
              <button
                type="button"
                onClick={closeMore}
                aria-label={t("navigation.close")}
                className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={openSearch}
              className="mt-2 flex min-h-11 w-full items-center gap-2.5 rounded-md border border-brand/20 bg-brand/[0.04] px-3 text-sm text-muted-foreground hover:bg-brand/10 hover:text-foreground"
            >
              <Search className="size-4 shrink-0" aria-hidden="true" />
              {t("command.open")}
            </button>

            <Link
              to="/agent/chat"
              onClick={closeMore}
              className="mt-1 flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              {t("layout.newChat")}
            </Link>

            {sessions.length > 0 && (
              <section className="mt-2 border-t border-border/60 pt-2" aria-label={t("layout.sessions")}>
                <p className="px-3 py-1 text-[10px] font-medium text-muted-foreground/70">{t("layout.sessions")}</p>
                {sessions.slice(0, 3).map((session) => (
                  <Link
                    key={session.session_id}
                    to={`/agent/chat?session=${session.session_id}`}
                    onClick={closeMore}
                    className={cn(
                      "flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm",
                      activeSessionId === session.session_id
                        ? "bg-muted/70 font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <MessageSquare className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{session.title?.trim() || t("layout.newConversation")}</span>
                  </Link>
                ))}
              </section>
            )}

            {NAVIGATION_GROUPS.map((group) => {
              const items = group.items.filter((item) => !PRIMARY_IDS.has(item.id));
              if (items.length === 0) return null;
              return (
                <section key={group.id} className="mt-2 border-t border-border/60 pt-2" aria-label={t(`navigation.groups.${group.id}`)}>
                  <p className="px-3 py-1 text-[10px] font-medium text-muted-foreground/70">{t(`navigation.groups.${group.id}`)}</p>
                  {items.map(({ id, to, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={closeMore}
                      className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {t(`layout.${id}`)}
                    </Link>
                  ))}
                </section>
              );
            })}
          </section>
        </div>
      )}
    </>
  );
}
