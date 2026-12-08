import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Ellipsis, Search, X } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { isNavigationActive, MOBILE_PRIMARY_NAV_IDS, NAVIGATION_GROUPS } from "./navigation";

/** These links live in the phone bottom bar, so the rail must not repeat them. */
const MOBILE_BOTTOM_NAV_IDS = new Set<string>(MOBILE_PRIMARY_NAV_IDS);

export function SidebarNavigation({
  collapsed,
  onNavigate,
  onOpenCommand,
}: {
  /** True when the rail is at icon width (peeking counts as expanded). */
  collapsed: boolean;
  /** Fired when a feature link is chosen, so the rail can collapse again. */
  onNavigate?: () => void;
  /** Opens the shared command palette. */
  onOpenCommand: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAllGroups, setShowAllGroups] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const secondaryActive = NAVIGATION_GROUPS.slice(2).some(({ items }) =>
    items.some(({ to }) => isNavigationActive(to, pathname)),
  );

  useEffect(() => {
    if (secondaryActive) setShowAllGroups(true);
  }, [secondaryActive]);

  useEffect(() => { setMenuOpen(false); }, [pathname, collapsed]);
  useEffect(() => {
    if (!menuOpen) return;
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();
    const close = () => setMenuOpen(false);
    const dismiss = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)
        && !triggerRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [menuOpen]);

  const groups = (compact: boolean, drawer = false) => {
    const visibleGroups = drawer || showAllGroups ? NAVIGATION_GROUPS : NAVIGATION_GROUPS.slice(0, 2);
    return visibleGroups.map(({ id, items }) => (
      <section key={id} aria-label={t(`navigation.groups.${id}`)} className={cn(id !== "research" && "border-t border-border/60 pt-2")}>
        {!compact && <p className={cn("mb-1 px-3 text-[10px] font-medium text-muted-foreground/70", !drawer && "max-md:hidden")}>{t(`navigation.groups.${id}`)}</p>}
        <div className="space-y-0.5">
          {items.map(({ id: itemId, to, icon: Icon }) => {
            const label = t(`layout.${itemId}`);
            const active = isNavigationActive(to, pathname);
            return (
              <Link key={to} to={to} aria-label={label} aria-current={active ? "page" : undefined}
                title={`${label} — ${t(`navigation.descriptions.${itemId}`)}`}
                onClick={() => { setMenuOpen(false); onNavigate?.(); }}
                className={cn("flex min-h-11 items-center rounded-md text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9",
                  compact ? "justify-center px-0" : "gap-2.5 px-3",
                  !compact && !drawer && "max-md:justify-center max-md:px-0",
                  !drawer && MOBILE_BOTTOM_NAV_IDS.has(itemId) && "max-md:hidden",
                  active
                    ? "border-s-2 border-s-brand bg-brand/10 font-medium text-foreground"
                    : "border-s-2 border-s-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
              >
                <Icon className={cn("size-[17px] shrink-0", active && "text-brand")} aria-hidden="true" />
                {!compact && <span className={cn("truncate", !drawer && "max-md:hidden")}>{label}</span>}
              </Link>
            );
          })}
        </div>
      </section>
    ));
  };

  return (
    <>
      <nav aria-label={t("layout.mainNavigation")}
        className={cn("mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden", collapsed ? "p-1" : "px-3 py-1 max-md:p-0.5")}
      >
        <button
          type="button"
          onClick={onOpenCommand}
          aria-label={t("command.open")}
          aria-keyshortcuts="Meta+K Control+K"
          title={t("command.open")}
          className={cn(
            "flex min-h-11 w-full items-center rounded-md border border-brand/20 bg-brand/[0.04] text-muted-foreground transition-colors hover:bg-brand/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9",
            collapsed ? "justify-center p-2" : "gap-2 px-2.5",
          )}
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate text-xs font-medium">{t("command.open")}</span>}
          {!collapsed && <kbd className="ms-auto rounded border border-border/60 bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">⌘K</kbd>}
        </button>
        {groups(collapsed)}
        {!collapsed && (
          <button type="button" onClick={() => setShowAllGroups((open) => !open)} aria-expanded={showAllGroups}
            title={showAllGroups ? t("layout.showLess") : t("navigation.groups.more")}
            className="mt-1 hidden min-h-9 w-full items-center gap-2 rounded-md px-3 text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex">
            {showAllGroups
              ? <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
              : <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />}
            <span>{showAllGroups ? t("layout.showLess") : t("navigation.groups.more")}</span>
          </button>
        )}
        <button ref={triggerRef} type="button" aria-label={t("navigation.menu")} title={t("navigation.menu")}
          aria-expanded={menuOpen} aria-controls="sidebar-feature-menu" onClick={() => setMenuOpen((open) => !open)}
          className={cn("mt-1 flex min-h-11 w-full justify-center rounded-md border border-border/60 p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !collapsed && "md:hidden")}
        ><Ellipsis className="h-4 w-4" aria-hidden="true" /></button>
      </nav>
      {menuOpen && (
        <nav ref={panelRef} id="sidebar-feature-menu" aria-label={t("navigation.menu")}
          className="fixed inset-y-0 start-[52px] z-40 w-[min(18rem,calc(100vw-52px))] space-y-3 overflow-y-auto border-e bg-card p-3 shadow-xl"
        >
          <div className="flex items-center justify-between px-3 py-1 text-sm font-medium">
            {t("navigation.menu")}
            <button type="button" aria-label={t("navigation.close")} onClick={() => { setMenuOpen(false); triggerRef.current?.focus(); }} className="rounded p-1.5 hover:bg-muted"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          {groups(false, true)}
        </nav>
      )}
    </>
  );
}
