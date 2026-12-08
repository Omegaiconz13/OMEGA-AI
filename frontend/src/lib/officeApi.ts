import { request } from "@/lib/api";

/**
 * The shared manual research-task board.
 *
 * Each module owns one surface's client instead of every endpoint growing the
 * 2.7k-line ``lib/api.ts``: this file pairs with ``/api/pixel-office`` exactly
 * as ``journalApi`` pairs with ``/journal``.
 */

export interface OfficeSnapshot {
  mode: "manual_planning";
  agents: { id: string; name: string; role: string; color: string; rank: "Operator" | "Senior" | "Lead"; load: number }[];
  tasks: { id: string; title: string; description: string; priority: "low" | "normal" | "high"; assigned_to: string | null; status: "queued" | "assigned" | "completed"; result: string }[];
}

export type OfficeAction = "create" | "assign" | "complete" | "rank";

export const getPixelOffice = (): Promise<OfficeSnapshot> =>
  request<OfficeSnapshot>("/api/pixel-office");

export const updatePixelOffice = (
  action: OfficeAction,
  arguments_: Record<string, unknown>,
): Promise<OfficeSnapshot> =>
  request<OfficeSnapshot>("/api/pixel-office/actions", {
    method: "POST",
    body: JSON.stringify({ action, arguments: arguments_ }),
  });
