import { Activity, BarChart3, BookOpen, Bot, Building2, CalendarClock, CandlestickChart, FileText, FlaskConical, Layers, LineChart, NotebookPen, WalletCards } from "lucide-react";

export const NAVIGATION_GROUPS = [
  { id: "research", items: [
    { id: "agent", to: "/agent/chat", icon: Bot },
    { id: "reports", to: "/reports", icon: FileText },
    { id: "researchArtifacts", to: "/research-artifacts", icon: BookOpen },
  ] },
  { id: "workspace", items: [
    { id: "paperTrading", to: "/paper-trading", icon: FlaskConical },
    { id: "portfolio", to: "/portfolio", icon: WalletCards },
    { id: "journal", to: "/journal", icon: NotebookPen },
    { id: "pixelOffice", to: "/pixel-office", icon: Building2 },
  ] },
  { id: "analysis", items: [
    { id: "alphaZoo", to: "/alpha-zoo", icon: Layers },
    { id: "researchLab", to: "/research-lab", icon: FlaskConical },
    { id: "charts", to: "/agent/charts", icon: LineChart },
    { id: "optionsLab", to: "/options", icon: CandlestickChart },
    { id: "correlation", to: "/correlation", icon: BarChart3 },
  ] },
  { id: "operations", items: [
    { id: "scheduled", to: "/scheduled", icon: CalendarClock },
    { id: "runtime", to: "/runtime", icon: Activity },
  ] },
] as const;

export type NavigationItem = typeof NAVIGATION_GROUPS[number]["items"][number];

/** Every destination, in rail order. Consumers look items up by id, never by copy. */
export const NAVIGATION_ITEMS: readonly NavigationItem[] = NAVIGATION_GROUPS.flatMap(
  (group) => [...group.items],
);

/**
 * The destinations the phone bottom bar shows.
 *
 * This is the only list of "which nav items are phone-primary": the bar reads
 * its label, path and icon from NAVIGATION_GROUPS, and the desk rail hides
 * exactly these ids at the phone breakpoint.
 */
export const MOBILE_PRIMARY_NAV_IDS = ["agent", "charts", "portfolio"] as const;

export function navigationItem(id: string): NavigationItem {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Unknown navigation item: ${id}`);
  return item;
}

export function isNavigationActive(to: string, pathname: string): boolean {
  return to === "/agent/chat"
    ? pathname === "/agent/chat" || pathname === "/agent"
    : pathname === to || pathname.startsWith(`${to}/`);
}
