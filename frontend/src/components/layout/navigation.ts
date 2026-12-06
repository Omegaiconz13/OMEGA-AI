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

export function isNavigationActive(to: string, pathname: string): boolean {
  return to === "/agent/chat"
    ? pathname === "/agent/chat" || pathname === "/agent"
    : pathname === to || pathname.startsWith(`${to}/`);
}
