import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, Outlet, useLocation, useSearchParams } from "react-router";
import { Check, ChevronDown, ChevronUp, Languages, Moon, Plus, Sun, Trash2, Pencil, MessageSquare, PanelLeftClose, Loader2, X, Info, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDarkMode } from "@/hooks/useDarkMode";
import { safeGet, safeSet } from "@/lib/storage";
import { useAgentStore } from "@/stores/agent";
import { useSessionsStore } from "@/stores/sessions";
import { BrandMark } from "@/components/common/BrandMark";
import { ConnectionBanner } from "@/components/layout/ConnectionBanner";
import { SUPPORTED_LANGUAGES } from "@/i18n";
import { toast } from "sonner";
import { SidebarNavigation } from "./SidebarNavigation";
import { MobileBottomNav } from "./MobileBottomNav";
import { PageHelp } from "./PageHelp";
import { CommandPalette } from "./CommandPalette";
import { WorkspaceMeta } from "./WorkspaceMeta";

// APP_VERSION is sourced from i18n locale files (app.version key) to keep a
// single source of truth across the footer and every localised README.

export function Layout() {
  const { t } = useTranslation();

  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();

  // Apply the saved light/dark/system preference and keep theme subscribers
  // (charts, highlighters) in sync when it changes.
  const { dark, toggle: toggleTheme } = useDarkMode();
  const sessions = useSessionsStore(s => s.sessions);
  const sessionsPhase = useSessionsStore(s => s.phase);
  const sessionsError = useSessionsStore(s => s.error);
  const refreshSessions = useSessionsStore(s => s.refresh);
  const sessionsLoading = sessionsPhase !== "settled";
  const pendingSessionActions = useRef(new Set<string>());
  const sseStatus = useAgentStore(s => s.sseStatus);
  const sseRetryAttempt = useAgentStore(s => s.sseRetryAttempt);
  // Rail model (ported from rook-ai): the sidebar rests at icon width, peeks
  // open on hover or keyboard focus, and can be pinned open. The stored
  // "qa-sidebar" preference keeps meaning "pinned", so existing users keep
  // their layout and the toggle still behaves the same.
  const [pinned, setPinned] = useState(() => safeGet("qa-sidebar") !== "collapsed");
  const [peek, setPeek] = useState(false);
  const expanded = pinned || peek;
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const sessionsPanelRef = useRef<HTMLDivElement>(null);
  const sessionsTriggerRef = useRef<HTMLButtonElement>(null);

  const activeSessionId = searchParams.get("session");
  const streamingSessionId = useAgentStore(s => s.streamingSessionId);

  useEffect(() => {
    if (!sessionsOpen) return;
    const dismiss = (event: MouseEvent) => {
      if (!sessionsPanelRef.current?.contains(event.target as Node)
        && !sessionsTriggerRef.current?.contains(event.target as Node)) setSessionsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSessionsOpen(false);
        sessionsTriggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", onKey);
    };
  }, [sessionsOpen]);

  useEffect(() => {
    safeSet("qa-sidebar", pinned ? "expanded" : "collapsed");
  }, [pinned]);

  useEffect(() => {
    const syncSidebarPreference = (event: StorageEvent) => {
      if (event.key !== null && event.key !== "qa-sidebar") return;
      setPinned(safeGet("qa-sidebar") !== "collapsed");
    };
    window.addEventListener("storage", syncSidebarPreference);
    return () => window.removeEventListener("storage", syncSidebarPreference);
  }, []);

  // A new page starts at icon width, exactly like the reference rail: the
  // peek is a transient hover state, not navigation state.
  useEffect(() => { setPeek(false); }, [pathname]);

  // One keyboard surface for the whole desk: Cmd/Ctrl+K toggles it, and a
  // bare slash opens it when the user is not already typing in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setAboutOpen(false);
        setCommandOpen((open) => !open);
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      setAboutOpen(false);
      setCommandOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const togglePinned = useCallback(() => {
    setPeek(false);
    setPinned((value) => !value);
  }, []);

  // Selecting a feature collapses the rail, whether it was pinned or peeking.
  const collapseRail = useCallback(() => {
    setPeek(false);
    setPinned(false);
  }, []);

  const onRailBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPeek(false);
  }, []);

  const loadSessions = useCallback(() => { void refreshSessions(); }, [refreshSessions]);

  const isAgentPage = pathname === "/" || pathname.startsWith("/agent");
  const previousRoute = useRef<{ isAgentPage: boolean; sessionId: string | null } | null>(null);
  useEffect(() => {
    const previous = previousRoute.current;
    previousRoute.current = { isAgentPage, sessionId: activeSessionId };
    // The initial list also covers a direct link to a session. Later route
    // changes fetch only for a different page or an unlisted session.
    if (previous?.isAgentPage !== isAgentPage || (
      activeSessionId && previous?.sessionId !== activeSessionId
      && !useSessionsStore.getState().has(activeSessionId)
    )) {
      loadSessions();
    }
  }, [isAgentPage, activeSessionId, loadSessions]);

  useEffect(() => {
    window.addEventListener("focus", loadSessions);
    return () => window.removeEventListener("focus", loadSessions);
  }, [loadSessions]);

  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutDialogRef = useRef<HTMLElement>(null);
  const aboutReturnFocusRef = useRef<HTMLElement | null>(null);

  const openAbout = useCallback(() => {
    const active = document.activeElement;
    aboutReturnFocusRef.current = active instanceof HTMLElement ? active : null;
    setAboutOpen(true);
  }, []);

  const closeAbout = useCallback(() => {
    setAboutOpen(false);
    aboutReturnFocusRef.current?.focus();
  }, []);

  // The About panel is a modal: Escape and backdrop clicks dismiss it, focus
  // cannot leave its two links, and dismissal returns the visitor to the
  // control that opened it. Keyboard users never fall back to the page root.
  const trapAboutFocus = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAbout();
      return;
    }
    if (event.key !== "Tab" || !aboutDialogRef.current) return;
    const focusable = Array.from(
      aboutDialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !aboutDialogRef.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !aboutDialogRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }, [closeAbout]);
  const visibleSessions = showAllSessions ? sessions : sessions.slice(0, 5);

  const deleteSession = async (sid: string) => {
    if (pendingSessionActions.current.has(sid)) return;
    pendingSessionActions.current.add(sid);
    try {
      await useSessionsStore.getState().remove(sid);
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.unknownError"));
    } finally {
      pendingSessionActions.current.delete(sid);
    }
  };

  const renameSession = async (sid: string) => {
    if (!renameValue.trim()) { setRenameTarget(null); return; }
    if (pendingSessionActions.current.has(sid)) return;
    pendingSessionActions.current.add(sid);
    const title = renameValue.trim();
    try {
      await useSessionsStore.getState().rename(sid, title);
      setRenameTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.unknownError"));
    } finally {
      pendingSessionActions.current.delete(sid);
    }
  };

  return (
    <div className="app-shell flex h-screen bg-background rtl:flex-row-reverse">
      <WorkspaceMeta />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {t('layout.skipToMain', { defaultValue: 'Skip to main content' })}
      </a>
      {/* Sidebar: a resting icon rail that peeks open on hover or focus and
          pins on click. While peeking it floats over the content instead of
          reflowing the page, so nothing jumps under the cursor. */}
      <aside
        aria-label={t('layout.sidebar', { defaultValue: 'Omega AI sidebar' })}
        onMouseEnter={() => setPeek(true)}
        onMouseLeave={() => setPeek(false)}
        onFocus={() => setPeek(true)}
        onBlur={onRailBlur}
        className={cn(
          "relative z-40 flex shrink-0 flex-col overflow-visible border-e border-border/70 bg-card transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] max-md:hidden",
          pinned ? "md:w-[212px]" : "md:w-[76px]"
        )}
      >
        <div
          data-rail-panel
          className={cn(
            "flex h-full min-h-0 flex-col",
            peek && !pinned && "max-md:static md:absolute md:inset-y-0 md:start-0 md:z-50 md:w-[212px] md:border-e md:border-border/70 md:bg-card md:shadow-2xl",
          )}
        >
        {/* Brand + pin. The toggle holds still while the panel grows, so a
            click never misses it. */}
        <div className={cn(
          "flex shrink-0 items-center border-b border-border/60 p-2 max-md:justify-center",
          expanded ? "gap-2.5" : "gap-1",
        )}>
          <button
            type="button"
            onClick={togglePinned}
            aria-label={pinned ? t('layout.collapse') : t('layout.expand')}
            aria-expanded={pinned}
            title={pinned ? t('layout.collapse') : t('layout.expand')}
            className="hidden size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          >
            {expanded
              ? <PanelLeftClose className="size-[18px]" aria-hidden="true" />
              // Collapsed, the toggle itself carries the app mark: one icon,
              // and the click that opens the rail is where the eye already is.
              : <BrandMark className="h-6 w-6" />}
          </button>
          {expanded && (
            <Link
              to="/agent/chat"
              aria-label="Omega AI"
              className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11 max-md:justify-center"
            >
              <BrandMark className="h-6 w-6 shrink-0" />
              <span className="truncate text-[19px] font-medium tracking-[-0.04em] max-md:hidden">Omega AI</span>
            </Link>
          )}
        </div>

        {/* Nav */}
        <SidebarNavigation collapsed={!expanded} onNavigate={collapseRail} onOpenCommand={() => { setAboutOpen(false); setCommandOpen(true); }} />

        <button
          ref={sessionsTriggerRef}
          type="button"
          aria-label={t("layout.sessions")}
          aria-expanded={sessionsOpen}
          aria-controls="sidebar-sessions"
          title={t("layout.sessions")}
          onClick={() => setSessionsOpen((open) => !open)}
          className={cn("mx-1 mt-2 flex size-11 shrink-0 items-center justify-center rounded-md border-t text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-9", expanded && "md:hidden")}
        >
          <MessageSquare className="h-4 w-4" />
        </button>

        {/* Compact layouts keep history and new-chat actions in a disclosure. */}
        {(expanded || sessionsOpen) && (
          <div
            ref={sessionsPanelRef}
            id="sidebar-sessions"
            aria-label={t("layout.sessions")}
            className={cn("overflow-auto flex flex-col border-border/60", sessionsOpen
              ? "fixed inset-y-0 start-[52px] z-40 w-[min(18rem,calc(100vw-52px))] border-e bg-card shadow-xl"
              : "flex-1 border-t mt-2 max-md:hidden")}
          >
            <div className="flex items-center justify-between px-4 py-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5" />
                {t('layout.sessions')}
              </span>
              <Link
                to="/agent/chat"
                onClick={() => setSessionsOpen(false)}
                aria-label={t('layout.newChat')}
                className="flex size-11 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-9"
                title={t('layout.newChat')}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Link>
              {sessionsOpen && <button type="button" aria-label={t("layout.collapse")} onClick={() => { setSessionsOpen(false); sessionsTriggerRef.current?.focus(); }} className="rounded p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>}
            </div>

            {sessionsOpen && sessionsError && (
              <div className="mx-3 mb-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs">
                <p>{t("layout.sessionsLoadFailed")} {sessionsError}</p>
                <button type="button" onClick={loadSessions} disabled={sessionsLoading} className="mt-2 rounded border px-2 py-1 disabled:opacity-50">{t("connection.retry")}</button>
              </div>
            )}

            <div className="px-2 pb-2 space-y-0.5 overflow-auto flex-1">
              {sessionsPhase === "initial" ? (
                <div className="space-y-1.5 px-2 py-1">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-7 rounded-md bg-muted/50 animate-pulse" />
                  ))}
                </div>
              ) : !sessionsError && sessions.length === 0 ? (
                <p className="px-3 py-2 text-xs text-muted-foreground/80">{t('layout.noSessions')}</p>
              ) : null}
              {visibleSessions.map((s) => {
                const isActive = s.session_id === activeSessionId;
                const isDeleting = deleteTarget === s.session_id;
                const isRenaming = renameTarget === s.session_id;
                return (
                  <div key={s.session_id} className="group relative flex items-center">
                    {isRenaming ? (
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") renameSession(s.session_id); if (e.key === "Escape") setRenameTarget(null); }}
                        onBlur={() => renameSession(s.session_id)}
                        aria-label={`${t('layout.rename')}: ${s.title || s.session_id}`}
                        className="flex-1 min-w-0 ps-3 pe-2 py-1.5 rounded-md text-xs border border-ring bg-background outline-none focus:ring-2 focus:ring-ring"
                      />
                    ) : (
                      <Link
                        to={`/agent/chat?session=${s.session_id}`}
                        onClick={() => setSessionsOpen(false)}
                        className={cn(
                          "flex-1 min-h-11 min-w-0 ps-3 pe-24 py-1.5 rounded-md text-xs transition-colors truncate block border-s md:min-h-0 md:pe-14",
                          isActive
                            ? "border-s-brand bg-muted/70 text-foreground font-medium"
                            : "border-s-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                        title={s.title || s.session_id}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {streamingSessionId === s.session_id ? (
                            <Loader2 className="h-3 w-3 shrink-0 animate-spin text-brand" />
                          ) : (
                            // Transparent placeholder keeps titles aligned with
                            // spinner rows without a meaningless gray dot.
                            <span className={cn(
                              "h-1.5 w-1.5 rounded-full shrink-0",
                              isActive ? "bg-brand" : "bg-transparent"
                            )} />
                          )}
                          <span className="min-w-0 truncate">{s.title?.trim() && s.title.trim().length >= 4 ? s.title : t("layout.newConversation")}</span>
                        </span>
                      </Link>
                    )}
                    {!isRenaming && isDeleting ? (
                      <div className="absolute right-0.5 flex items-center gap-0.5">
                        <button onClick={() => deleteSession(s.session_id)} className="p-1.5 text-danger hover:bg-danger/10 rounded text-[10px] font-medium">{t('layout.confirm')}</button>
                        <button onClick={() => setDeleteTarget(null)} className="p-1.5 text-muted-foreground hover:bg-muted rounded text-[10px]">{t('layout.cancel')}</button>
                      </div>
                    ) : !isRenaming ? (
                      <div className="absolute end-0.5 flex items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                        <button
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRenameTarget(s.session_id); setRenameValue(s.title || ""); }} aria-label={`${t('layout.rename')}: ${s.title || s.session_id}`}
                          className="flex size-10 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-7"
                          title={t('layout.rename')}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDeleteTarget(s.session_id); }} aria-label={`${t('layout.delete')}: ${s.title || s.session_id}`}
                          className="flex size-10 items-center justify-center rounded text-muted-foreground hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-7"
                          title={t('layout.delete')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {sessions.length > 5 && (
                <button type="button" onClick={() => setShowAllSessions((show) => !show)} aria-expanded={showAllSessions}
                  aria-label={`${showAllSessions ? t("layout.showLess") : t("layout.showAll")} ${t("layout.sessions")}`}
                  className="flex w-full items-center gap-1.5 rounded-md px-3 py-1.5 text-start text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                  {showAllSessions
                    ? <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
                    : <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />}
                  {showAllSessions ? t("layout.showLess") : t("layout.showAll")}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Spacer when the rail is at icon width */}
        {!expanded && <div className="flex-1" />}

        {/* Footer */}
        <div className={cn("mt-auto shrink-0 border-t border-border/60", !expanded ? "p-1 flex flex-col items-center gap-1" : "p-3 space-y-2 max-md:p-1 max-md:flex max-md:flex-col max-md:items-center max-md:gap-1 max-md:space-y-0")}>
          {!expanded ? (
            <>
              <Link to="/settings" aria-label={t("layout.settings")} title={t("layout.settings")} onClick={collapseRail} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground max-md:hidden">
                <Settings className="size-3.5" aria-hidden="true" />
              </Link>
              <button type="button" aria-label={t("layout.about")} title={t("layout.about")} onClick={openAbout} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                <Info className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
                title={dark ? "Switch to light theme" : "Switch to dark theme"}
                className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:flex max-md:size-11 max-md:items-center max-md:justify-center max-md:p-0"
              >
                {dark ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
              </button>
              <LanguageSwitcher compact />
              <span className="sr-only">{t("app.version")}</span>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1 max-md:items-center">
                <Link to="/settings" aria-label={t("layout.settings")} title={t("layout.settings")} onClick={collapseRail}
                  className="flex min-h-11 items-center gap-2 rounded-md p-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:hidden">
                  <Settings className="size-3.5 shrink-0" aria-hidden="true" /><span className="max-md:hidden">{t("layout.settings")}</span>
                </Link>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
                  title={dark ? "Switch to light theme" : "Switch to dark theme"}
                  className="flex min-h-11 items-center gap-2 rounded-md p-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:size-11 max-md:justify-center max-md:p-0"
                >
                  {dark ? <Sun className="size-3.5 shrink-0" aria-hidden="true" /> : <Moon className="size-3.5 shrink-0" aria-hidden="true" />}
                  <span className="max-md:hidden">{dark ? "Light mode" : "Dark mode"}</span>
                </button>
                <LanguageSwitcher />
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/80 max-md:hidden">
                  <span>{t('app.version')}</span><span aria-hidden="true">·</span>
                  <button type="button" onClick={openAbout} className="transition-colors hover:text-foreground">{t('layout.about')}</button>
                </div>
              </div>
            </>
          )}
        </div>
        </div>
      </aside>

      {/* Main */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {sessionsError ? (
          <div role="alert" className="flex items-center gap-2 border-b border-warning/30 bg-warning/10 px-3 py-2 text-xs sm:px-4">
            <span className="min-w-0 flex-1 truncate text-muted-foreground" title={sessionsError}>
              <span className="font-medium text-warning max-sm:hidden">{t("layout.sessionsLoadFailed")}</span>{" "}
              <span className="hidden text-warning max-sm:inline">{t("connection.disconnected")}</span>
              <span className="max-sm:hidden">{sessionsError}</span>
            </span>
            <button type="button" onClick={loadSessions} disabled={sessionsLoading} className="shrink-0 rounded-md border px-2 py-1 disabled:opacity-50">
              {sessionsLoading ? t("settings.loading") : t("connection.retry")}
            </button>
            <Link to="/settings" className="shrink-0 text-brand underline">{t("layout.settings")}</Link>
          </div>
        ) : <ConnectionBanner status={sseStatus} retryAttempt={sseRetryAttempt} />}
        <main id="main" className="flex-1 min-h-0 flex flex-col overflow-auto max-md:pb-[58px]">
          <PageHelp />
          <Outlet />
        </main>
      </div>
      <MobileBottomNav onOpenCommand={() => { setAboutOpen(false); setCommandOpen(true); }} />
      {aboutOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAbout(); }}>
          <section ref={aboutDialogRef} role="dialog" aria-modal="true" aria-labelledby="about-title" onKeyDown={trapAboutFocus} className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <BrandMark className="mt-0.5 size-8 shrink-0" />
              <div><h2 id="about-title" className="font-semibold">{t("layout.aboutTitle")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("layout.aboutDescription")}</p></div>
            </div>
            <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">{t("app.version")}</p>
            <button type="button" autoFocus onClick={closeAbout} className="mt-4 min-h-11 w-full rounded-md bg-brand px-3 py-2.5 text-sm font-medium text-brand-foreground hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("layout.aboutClose")}</button>
          </section>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Language switcher — dropdown listing every language registered in
// src/i18n/index.ts. Persists the choice via i18next's localStorage detector
// and emits the `languageChanged` event handled in the i18n module to flip
// <html dir/lang> for RTL languages.
//
// Positioning: the menu uses `position: fixed` and is placed at
// `(triggerLeft, triggerTop - gap)`. This bypasses every ancestor's
// `overflow: hidden/auto/scroll`, stacking contexts, and CSS direction
// rules, so the dropdown is *always* fully visible regardless of where
// the trigger sits in the layout or which language is active. We measure
// the trigger with getBoundingClientRect() and update on resize/scroll.
// ---------------------------------------------------------------------------
function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const menuId = useId();
  const [menuStyle, setMenuStyle] = useState<{ left: number; bottom: number; minWidth: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent | TouchEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest?.("[data-lang-menu]")
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      const active = document.activeElement;
      if (triggerRef.current?.contains(active) || menuRef.current?.contains(active)) {
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("touchstart", onClick, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("touchstart", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Recompute the menu's fixed coordinates whenever it opens, or whenever
  // the viewport changes (resize / scroll / language switch). The menu is
  // anchored to the trigger's *left edge* and sits *above* the trigger.
  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      // Anchor: align the menu's right edge with the trigger's right edge,
      // then clamp to the viewport so the menu never overflows the screen.
      const menuWidth = 160; // px — approx longest label "العربية" + padding
      const gap = 4; // mb-1
      const desiredLeft = r.right - menuWidth;
      const maxLeft = window.innerWidth - menuWidth - 8;
      const minLeft = 8;
      const left = Math.max(minLeft, Math.min(maxLeft, desiredLeft));
      setMenuStyle({
        left,
        // distance from viewport bottom: viewport height − trigger top + gap
        bottom: window.innerHeight - r.top + gap,
        minWidth: menuWidth,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // i18n.language (singular) is the primary active language. We try an exact
  // match first against SUPPORTED_LANGUAGES. If that fails (e.g. a regional
  // variant like "ja-JP"), we fall back to i18n.languages (plural) which
  // includes both the detected and resolved codes. NOTE: i18n.languages
  // always contains the fallback language ("en"), so it must NOT be the
  // primary match — otherwise "en" being first in SUPPORTED_LANGUAGES
  // would always win and the switcher would never show any other language.
  const current =
    SUPPORTED_LANGUAGES.find((l) => l.code === i18n.language) ??
    SUPPORTED_LANGUAGES.find((l) => i18n.languages?.includes(l.code)) ??
    SUPPORTED_LANGUAGES[0];

  const focusMenuItem = (position: "first" | "last") => {
    window.setTimeout(() => {
      const buttons = menuRef.current?.querySelectorAll<HTMLButtonElement>("button");
      if (!buttons?.length) return;
      buttons[position === "first" ? 0 : buttons.length - 1].focus();
    }, 0);
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!open) setOpen(true);
    focusMenuItem(event.key === "ArrowDown" ? "first" : "last");
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    if (buttons.length === 0) return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const next = index === -1 ? (delta === 1 ? 0 : buttons.length - 1) : (index + delta + buttons.length) % buttons.length;
      buttons[next].focus();
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      buttons[event.key === "Home" ? 0 : buttons.length - 1].focus();
    }
  };

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("layout.language")}
        className="flex items-center gap-1 p-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground max-md:size-11 max-md:justify-center max-md:p-0"
      >
        <Languages className="h-3.5 w-3.5 shrink-0" />
        {!compact && <span className="whitespace-nowrap max-md:hidden">{current.label}</span>}
        {!compact && <ChevronDown className={cn("h-3 w-3 shrink-0 transition-transform max-md:hidden", open && "rotate-180")} />}
      </button>
      {open && menuStyle && (
        <ul
          ref={menuRef}
          id={menuId}
          data-lang-menu
          aria-label={t("layout.language")}
          onKeyDown={onMenuKeyDown}
          style={{
            position: "fixed",
            left: menuStyle.left,
            bottom: menuStyle.bottom,
            minWidth: menuStyle.minWidth,
            zIndex: 60,
          }}
          className="max-h-[min(70vh,32rem)] overflow-y-auto rounded-md border border-border/60 bg-popover shadow-lg ring-1 ring-black/5"
        >
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang.code === current.code;
            return (
              <li key={lang.code}>
                <button
                  type="button"
                  onClick={() => {
                    i18n.changeLanguage(lang.code).catch(console.error);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  aria-current={active || undefined}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2 px-2.5 py-1.5 text-xs transition-colors hover:bg-muted hover:text-foreground md:min-h-7",
                    active && "text-foreground",
                  )}
                >
                  <span className="flex-1 text-start whitespace-nowrap">{lang.label}</span>
                  {active && <Check className="h-3 w-3 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
