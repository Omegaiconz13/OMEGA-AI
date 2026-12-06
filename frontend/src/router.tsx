import { Suspense, lazy, type ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { Layout } from "@/components/layout/Layout";

const Home = lazy(() => import("@/pages/Home").then((m) => ({ default: m.Home })));
const Agent = lazy(() => import("@/pages/Agent").then((m) => ({ default: m.Agent })));
const RunDetail = lazy(() =>
  import("@/pages/RunDetail").then((m) => ({ default: m.RunDetail })),
);
const Compare = lazy(() =>
  import("@/pages/Compare").then((m) => ({ default: m.Compare })),
);
const HistoryStorage = lazy(() => import("./components/settings/HistoryStorageSettings").then(m => ({ default: m.HistoryStorageSettings })));
const Settings = lazy(() =>
  import("@/pages/Settings").then((m) => ({ default: m.Settings })),
);
const Runtime = lazy(() =>
  import("@/pages/Runtime").then((m) => ({ default: m.Runtime })),
);
const Scheduled = lazy(() =>
  import("@/pages/Scheduled").then((m) => ({ default: m.Scheduled })),
);
const Reports = lazy(() =>
  import("@/pages/Reports").then((m) => ({ default: m.Reports })),
);
const ResearchArtifacts = lazy(() =>
  import("@/pages/ResearchArtifacts").then((m) => ({ default: m.ResearchArtifacts })),
);
const ResearchLab = lazy(() => import("@/pages/ResearchLab").then((m) => ({ default: m.ResearchLab })));
const PaperTrading = lazy(() => import("@/pages/PaperTrading").then((m) => ({ default: m.PaperTrading })));
const Portfolio = lazy(() =>
  import("@/pages/Portfolio").then((m) => ({ default: m.Portfolio })),
);
const Journal = lazy(() => import("@/pages/Journal").then((m) => ({ default: m.Journal })));
const Correlation = lazy(() =>
  import("@/pages/Correlation").then((m) => ({ default: m.Correlation })),
);
const AlphaZoo = lazy(() =>
  import("@/pages/AlphaZoo").then((m) => ({ default: m.AlphaZoo })),
);
const PixelOffice = lazy(() =>
  import("@/pages/PixelOffice").then((m) => ({ default: m.PixelOffice })),
);
const Charts = lazy(() =>
  import("@/pages/Charts").then((m) => ({ default: m.Charts })),
);
const OptionsLab = lazy(() =>
  import("@/pages/OptionsLab").then((m) => ({ default: m.OptionsLab })),
);
const Privacy = lazy(() => import("@/pages/Privacy").then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import("@/pages/Terms").then((m) => ({ default: m.Terms })));
const Cookies = lazy(() => import("@/pages/Cookies").then((m) => ({ default: m.Cookies })));
const Refunds = lazy(() => import("@/pages/Refunds").then((m) => ({ default: m.Refunds })));
const NotFound = lazy(() => import("@/pages/NotFound").then((m) => ({ default: m.NotFound })));

function PageLoader() {
  return (
    <div className="flex h-[60vh] items-center justify-center text-muted-foreground">
      Loading…
    </div>
  );
}

function wrap(Component: ComponentType) {
  return (
    <Suspense fallback={<PageLoader />}>
      <Component />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  // Marketing landing page: full-bleed at the root, outside the workspace shell
  // so it is not boxed in by the sidebar and page-help chrome. "/about" stays
  // as the alias older links point at. Entering the agent means /agent/chat:
  // the chat is the front door, and the rest of the workspace lives under /agent/*.
  { path: "/", element: wrap(Home) },
  { path: "/about", element: wrap(Home) },
  // Public legal documents: readable without the workspace running behind them,
  // and linked from every page's footer.
  { path: "/privacy", element: wrap(Privacy) },
  { path: "/terms", element: wrap(Terms) },
  { path: "/cookies", element: wrap(Cookies) },
  { path: "/refunds", element: wrap(Refunds) },
  {
    element: <Layout />,
    children: [
      // The chat is the agent's front door; /agent keeps old links working.
      { path: "/agent/chat", element: wrap(Agent) },
      { path: "/agent", element: <Navigate to="/agent/chat" replace /> },
      { path: "/runtime", element: wrap(Runtime) },
      { path: "/scheduled", element: wrap(Scheduled) },
      { path: "/reports", element: wrap(Reports) },
      { path: "/research-artifacts", element: wrap(ResearchArtifacts) },
      { path: "/research-lab", element: wrap(ResearchLab) },
      { path: "/paper-trading", element: wrap(PaperTrading) },
      { path: "/journal", element: wrap(Journal) },
      { path: "/pixel-office", element: wrap(PixelOffice) },
      { path: "/portfolio", element: wrap(Portfolio) },
      { path: "/settings", element: wrap(Settings) },
      { path: "/history-storage", element: wrap(HistoryStorage) },
      { path: "/runs/:runId", element: wrap(RunDetail) },
      { path: "/compare", element: wrap(Compare) },
      { path: "/correlation", element: wrap(Correlation) },
      { path: "/agent/charts", element: wrap(Charts) },
      // /charts is still the API prefix (/charts/meta, /charts/bars), so old
      // chart links redirect instead of colliding with the API.
      { path: "/charts", element: <Navigate to="/agent/charts" replace /> },
      { path: "/options", element: wrap(OptionsLab) },
      { path: "/alpha-zoo", element: wrap(AlphaZoo) },
      { path: "/alpha-zoo/bench", element: wrap(AlphaZoo) },
      { path: "/alpha-zoo/compare", element: wrap(AlphaZoo) },
      { path: "/alpha-zoo/:alphaId", element: wrap(AlphaZoo) },
    ],
  },
  // Unknown addresses get the standalone 404 rather than the workspace shell:
  // that page owns its own navigation, so two chromes never render at once.
  { path: "*", element: wrap(NotFound) },
]);
