import { Activity, BarChart3, Beaker, BookOpen, Bot, Building2, CalendarClock, CandlestickChart, FileText, Layers, LineChart, NotebookPen, WalletCards, FlaskConical } from "lucide-react";

export const NAVIGATION_GROUPS = [
  {
    id: "workspace",
    collapsible: false,
    defaultOpen: true,
    items: [
      { id: "agent", to: "/agent/chat", icon: Bot },
      { id: "reports", to: "/reports", icon: FileText },
      { id: "researchArtifacts", to: "/research-artifacts", icon: BookOpen },
      { id: "paperTrading", to: "/paper-trading", icon: FlaskConical },
      { id: "portfolio", to: "/portfolio", icon: WalletCards },
      { id: "journal", to: "/journal", icon: NotebookPen },
    ],
  },
  {
    id: "analysis",
    collapsible: true,
    defaultOpen: true,
    items: [
      { id: "alphaZoo", to: "/alpha-zoo", icon: Layers },
      { id: "researchLab", to: "/research-lab", icon: Beaker },
      { id: "charts", to: "/agent/charts", icon: LineChart },
      { id: "optionsLab", to: "/options", icon: CandlestickChart },
      { id: "correlation", to: "/correlation", icon: BarChart3 },
    ],
  },
  {
    id: "operations",
    collapsible: true,
    defaultOpen: true,
    items: [
      { id: "scheduled", to: "/scheduled", icon: CalendarClock },
      { id: "runtime", to: "/runtime", icon: Activity },
    ],
  },
  {
    id: "more",
    collapsible: true,
    defaultOpen: false,
    items: [
      { id: "pixelOffice", to: "/pixel-office", icon: Building2 },
    ],
  },
] as const;

export type NavigationItem = typeof NAVIGATION_GROUPS[number]["items"][number];

export function isNavigationActive(to: string, pathname: string): boolean {
  return to === "/" ? pathname === "/" || pathname === "/agent/chat"
    : pathname === to || pathname.startsWith(`${to}/`);
}
