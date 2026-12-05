import { createRoot, type Root } from "react-dom/client";
import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerSidePanel, unregisterSidePanel, type SidePanelHandle } from "@luxalgo/vela/plugin";
import { NinethChat } from "./NinethChat";
import { ReplayWorkbench } from "./ReplayWorkbench";

/**
 * The "Nineth" side panel — the workspace's own quant, opened from the chart
 * sidebar. The shell owns the header chrome; the body is a React chat mount.
 */
const PANEL_ID = "vibe.nineth";
const ICON_ID = "vibe-nineth";
const WORKBENCH_PANEL_ID = "vibe.workbench";
const WORKBENCH_ICON_ID = "vibe-pine-script";

const WORKBENCH_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5.5 3-3 5 3 5M10.5 3l3 5-3 5M9 2l-2 12"/></svg>';

const NINETH_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"',
  'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M8 1.75c-3.4 0-6.25 2.8-6.25 6.25S4.6 14.25 8 14.25s6.25-2.8 6.25-6.25S11.4 1.75 8 1.75Z"/>',
  '<path d="M4.9 6.2h6.2M5.9 9.8h4.2"/>',
  "</svg>",
].join("");

let registered = false;
let root: Root | null = null;

/** Registers the panel once per app load; safe to call on every chart mount. */
export function ensureNinethPanel(): void {
  if (registered) return;
  registered = true;
  registerIcon(ICON_ID, NINETH_ICON);
  registerSidePanel({
    id: PANEL_ID,
    title: "Nineth",
    icon: ICON_ID,
    order: 20,
    width: 380,
    resizable: true,
    minWidth: 280,
    maxWidth: 560,
    placement: "column",
    mount: (_ctx, body): SidePanelHandle => {
      root = createRoot(body);
      root.render(<NinethChat />);
      return {
        destroy: () => {
          // Capture THIS mount's root before clearing the slot: a StrictMode
          // remount may install a fresh root between destroy and the queued
          // unmount, and that new tree must survive.
          const dying = root;
          root = null;
          // React renders asynchronously; detach after the current frame so a
          // teardown during a commit does not tear the tree mid-write.
          queueMicrotask(() => { void dying?.unmount(); });
        },
      };
    },
  });
  registerIcon(WORKBENCH_ICON_ID, WORKBENCH_ICON);
  registerSidePanel({
    id: WORKBENCH_PANEL_ID,
    title: "Pine Script",
    icon: WORKBENCH_ICON_ID,
    order: 25,
    width: 340,
    resizable: true,
    minWidth: 280,
    maxWidth: 520,
    placement: "column",
    mount: (context, body): SidePanelHandle => {
      const workbenchRoot = createRoot(body);
      workbenchRoot.render(<ReplayWorkbench context={context} />);
      return { destroy: () => { queueMicrotask(() => { void workbenchRoot.unmount(); }); } };
    },
  });
}

export function removeNinethPanel(): void {
  if (!registered) return;
  registered = false;
  unregisterSidePanel(PANEL_ID);
  unregisterSidePanel(WORKBENCH_PANEL_ID);
}
