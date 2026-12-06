import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerWidgetAction } from "@luxalgo/vela/plugin";

/**
 * Topbar entry for bar replay: one toggle for the active chart's replay.
 * Starting rewinds to roughly the last hundred bars of the loaded history and
 * stays paused — the statusline's replay badge and the replay watermark show
 * where it stands.
 */
const ACTION_ID = "vibe.replay.toggle";
const ICON_ID = "vibe-replay";

const REPLAY_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"',
  'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M3.25 3.25v3.5h3.5"/>',
  '<path d="M3.6 6.6a5 5 0 1 1-.35 3.4"/>',
  "</svg>",
].join("");

const REPLAY_BARS_MS: Record<string, number> = {
  "1": 60_000,
  "5": 300_000,
  "15": 900_000,
  "30": 1_800_000,
  "60": 3_600_000,
  "240": 14_400_000,
  "1D": 86_400_000,
  W: 604_800_000,
  "1M": 2_592_000_000,
};

let registered = false;

/** Registers the action once per app load; safe to call on every chart mount. */
export function ensureReplayAction(): void {
  if (registered) return;
  registered = true;
  registerIcon(ICON_ID, REPLAY_ICON);
  registerWidgetAction({
    id: ACTION_ID,
    target: "topbar",
    label: "Replay",
    icon: ICON_ID,
    iconOnly: true,
    align: "right",
    active: (ctx) => ctx.chart.replay.state.active,
    run: (ctx) => {
      const replay = ctx.chart.replay;
      if (replay.state.active) {
        replay.stop();
        return;
      }
      const bounds = replay.bounds;
      if (!bounds) {
        ctx.toast("Load a chart first", "info");
        return;
      }
      const step = REPLAY_BARS_MS[ctx.timeframe] ?? 86_400_000;
      const from = Math.max(bounds.first, bounds.last - 100 * step);
      void replay.start({ from });
    },
  });
}
