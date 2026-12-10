import { PineWorkerEngine } from "@luxalgo/vela-pinets";
import type { PineWorkerOptions } from "@luxalgo/vela-pinets";

// The Pine engine every workspace cell builds. It lives here rather than inline
// in the chart component so the options are one reviewable list, and so the
// panel, the tests and the workspace agree on what a script can rely on.

/**
 * Declaration props the settings dialog's Properties tab publishes: a strategy's
 * account, costs and sizing. Indicators own none of these keys and therefore keep
 * an inputs-only dialog, which is what a study should have.
 */
export const PINE_PROPS = [
  "initial_capital",
  "default_qty_type",
  "default_qty_value",
  "commission_type",
  "commission_value",
  "slippage",
  "pyramiding",
] as const;

/** Host defaults applied beneath a script's own declaration values. */
export const PINE_DEFAULT_PROPS = {
  initial_capital: 10_000,
  commission_type: "strategy.commission.percent",
  commission_value: 0.04,
  slippage: 1,
  pyramiding: 0,
} as const;

/**
 * A Content-Security-Policy that blocks `blob:` stops the inlined worker from
 * spawning. Deployments in that position point `VITE_VELA_PINE_WORKER` at a copy
 * of the worker file they host; everywhere else the addon's own bundle is used.
 */
export function pineWorkerOptions(): PineWorkerOptions {
  const workerUrl = import.meta.env.VITE_VELA_PINE_WORKER?.trim();
  return {
    props: PINE_PROPS,
    defaultProps: { ...PINE_DEFAULT_PROPS },
    ...(workerUrl ? { workerUrl } : {}),
  };
}

/** One engine per chart: the worker dies with its chart. */
export function createPineEngine(): PineWorkerEngine {
  return new PineWorkerEngine(pineWorkerOptions());
}
