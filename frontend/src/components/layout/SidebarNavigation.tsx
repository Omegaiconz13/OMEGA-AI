import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, Search, X } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { safeGet, safeSet } from "@/lib/storage";
import { isNavigationActive, NAVIGATION_GROUPS } from "./navigation";

const NAV_STORAGE_KEYS = { analysis: "qa-nav-analysis", operations: "qa-nav-operations", more: "qa-nav-more" } as const;

type CollapsibleGroupId = keyof typeof NAV_STORAGE_KEYS;

function readGroupState(id: CollapsibleGroupId): boolean {
  const stored = safeGet(NAV_STORAGE_KEYS[id]);
  return stored === "open" || (stored === null && id !== "more");
}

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
  const [openGroups, setOpenGroups] = useState<Record<CollapsibleGroupId, boolean>>(() => ({
    analysis: readGroupState("analysis"),
    operations: readGroupState("operations"),
    more: readGroupState("more"),
  }));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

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

  const toggleGroup = (id: CollapsibleGroupId) => {
    setOpenGroups((current) => {
      const open = !current[id];
      safeSet(NAV_STORAGE_KEYS[id], open ? "open" : "closed");
      return { ...current, [id]: open };
    });
  };

  const groups = (compact: boolean, drawer = false) => NAVIGATION_GROUPS.map(({ id, collapsible, items }) => {
    const collapsibleId = id === "analysis" || id === "operations" || id === "more" ? id : null;
    const open = compact || !collapsible || (collapsibleId !== null && openGroups[collapsibleId]);
    const label = t(`navigation.groups.${id}`);
    return (
      <section key={id} aria-label={label} className={cn(id !== "workspace" && "border-t border-border/60 pt-2")}>
        {!compact && (collapsible && collapsibleId ? (
          <button type="button" aria-label={label} aria-expanded={open} aria-controls={`nav-group-${id}`} onClick={() => toggleGroup(collapsibleId)}
            className={cn("mb-0.5 flex h-8 w-full items-center justify-between rounded-md px-3 text-[11px] font-medium text-muted-foreground/80 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11", !drawer && "max-md:flex")}>
            <span>{label}</span><ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        ) : (
          <p className={cn("mb-0.5 px-3 py-1 text-[11px] font-medium text-muted-foreground/80", !drawer && "max-md:hidden")}>{label}</p>
        ))}
        {open && <div id={collapsibleId ? `nav-group-${id}` : undefined} className="space-y-0.5">
          {items.map(({ id: itemId, to, icon: Icon }) => {
            const itemLabel = t(`layout.${itemId}`);
            const active = isNavigationActive(to, pathname);
            return (
              <Link key={to} to={to} aria-label={itemLabel} aria-current={active ? "page" : undefined}
                title={`${itemLabel} — ${t(`navigation.descriptions.${itemId}`)}`}
                onClick={() => { setMenuOpen(false); onNavigate?.(); }}
                className={cn("flex h-11 items-center border-s rounded-md text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9",
                  compact ? "justify-center px-0" : "gap-2.5 px-3",
                  !compact && !drawer && "max-md:justify-center max-md:px-0",
                  active
                    ? "border-s-brand bg-muted/70 font-medium text-foreground"
                    : "border-s-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
              >
                <Icon className={cn("size-[17px] shrink-0", active && "text-brand")} aria-hidden="true" />
                {!compact && <span className={cn("truncate", !drawer && "max-md:hidden")}>{itemLabel}</span>}
              </Link>
            );
          })}
        </div>}
      </section>
    );
  });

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
 "flex min-h-11 w-full items-center rounded-md border border-border/60 bg-card/60 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9",
 collapsed ? "justify-center p-2" : "gap-2 px-2.5",
 )}
 >
 <Search className="size-4 shrink-0" aria-hidden="true" />
 {!collapsed && <span className="truncate text-xs font-medium">{t("command.open")}</span>}
 {!collapsed && <kbd className="ms-auto rounded border border-border/60 bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">⌘K</kbd>}
 </button>
 <button ref={triggerRef} type="button" aria-label={t("navigation.menu")} title={t("navigation.menu")}
          aria-expanded={menuOpen} aria-controls="sidebar-feature-menu" onClick={() => setMenuOpen((open) => !open)}
          className={cn("flex min-h-11 w-full justify-center rounded-md border border-border/60 p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !collapsed && "md:hidden")}
        ><Menu className="h-4 w-4" aria-hidden="true" /></button>
        {groups(collapsed)}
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
