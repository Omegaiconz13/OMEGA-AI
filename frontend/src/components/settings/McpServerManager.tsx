import { useState, type FormEvent } from "react";
import { AlertTriangle, Cable, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import {
  deleteMcpServer,
  upsertMcpServer,
  type ExtensionMcpServer,
  type ExtensionsResponse,
  type McpServerInput,
} from "@/lib/extensionsApi";
import { cn } from "@/lib/utils";

const fieldClass =
  "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60";
const labelClass = "grid gap-1.5 text-xs font-medium";

interface ServerForm {
  name: string;
  transport: McpServerInput["transport"];
  command: string;
  args: string;
  url: string;
  env: string;
  headers: string;
  enabledTools: string;
  toolTimeout: string;
}

const EMPTY_FORM: ServerForm = {
  name: "",
  transport: "stdio",
  command: "",
  args: "",
  url: "",
  env: "",
  headers: "",
  enabledTools: "*",
  toolTimeout: "30",
};

function parseLines(value: string): string[] {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function parseKeyValues(value: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of parseLines(value)) {
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const entry = line.slice(separator + 1).trim();
    if (key) result[key] = entry;
  }
  return result;
}

function toForm(server: ExtensionMcpServer): ServerForm {
  return {
    name: server.name,
    transport: server.transport,
    command: server.command,
    args: server.args.join("\n"),
    url: server.url,
    env: "",
    headers: "",
    enabledTools: server.enabled_tools.join(", "),
    toolTimeout: String(server.tool_timeout),
  };
}

export function McpServerManager({
  data,
  onUpdate,
}: {
  data: ExtensionsResponse;
  onUpdate: (next: ExtensionsResponse) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<ServerForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ExtensionMcpServer | null>(null);
  const existing = data.mcp_servers.find((server) => server.name === editing);

  const startNew = () => {
    setEditing("__new__");
    setForm(EMPTY_FORM);
    setError(null);
  };

  const startEdit = (server: ExtensionMcpServer) => {
    setEditing(server.name);
    setForm(toForm(server));
    setError(null);
  };

  const close = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) {
      setError(
        t("settings.mcpInvalidName", {
          defaultValue: "Use lowercase letters, numbers, dots, dashes, or underscores for the server name.",
        }),
      );
      return;
    }
    if (form.transport === "stdio" && !form.command.trim()) {
      setError(t("settings.mcpCommandRequired", { defaultValue: "Enter the command to launch this server." }));
      return;
    }
    if (form.transport !== "stdio" && !form.url.trim()) {
      setError(t("settings.mcpUrlRequired", { defaultValue: "Enter the server URL." }));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const next = await upsertMcpServer(name, {
        transport: form.transport,
        command: form.command.trim(),
        args: parseLines(form.args),
        url: form.url.trim(),
        env: parseKeyValues(form.env),
        headers: parseKeyValues(form.headers),
        enabled_tools: form.enabledTools.split(/[,\s]+/).map((tool) => tool.trim()).filter(Boolean),
        tool_timeout: Number(form.toolTimeout) || 30,
      });
      onUpdate(next);
      toast.success(t("settings.mcpSaved", { defaultValue: "MCP server saved." }));
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    setRemoving(removeTarget.name);
    setError(null);
    try {
      const next = await deleteMcpServer(removeTarget.name);
      onUpdate(next);
      toast.success(t("settings.mcpRemoved", { defaultValue: "MCP server removed." }));
      setRemoveTarget(null);
      if (editing === removeTarget.name) close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Cable className="h-4 w-4 text-primary" />
            <h3 className="text-base font-semibold">
              {t("settings.mcpServers", { defaultValue: "External MCP servers" })}
            </h3>
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t("settings.mcpServersDesc", {
              defaultValue: "Let the agent call tools from MCP servers you run. Changes apply to new agent sessions.",
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          disabled={!data.writable || editing === "__new__"}
          className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("settings.mcpAdd", { defaultValue: "Add server" })}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t("settings.mcpConfigPath", { defaultValue: "Config" })}</span>
        <code className="break-all font-mono">{data.config_path}</code>
        <span className={cn("rounded-full px-2 py-0.5", data.writable ? "bg-success/10 text-success" : "bg-warning/10 text-warning")}>
          {data.writable
            ? t("settings.mcpWritable", { defaultValue: "editable" })
            : t("settings.mcpReadOnly", { defaultValue: "read-only JSON required" })}
        </span>
      </div>

      <p className="text-xs text-muted-foreground">
        {t("settings.mcpOauthHint", {
          defaultValue: "OAuth-backed servers keep their credentials in the config file; existing OAuth settings are never exposed here and are preserved when you edit the server.",
        })}
      </p>

      {data.config_error && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {data.config_error}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {data.mcp_servers.length === 0 && editing !== "__new__" ? (
        <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
          <p>{t("settings.mcpEmpty", { defaultValue: "No external MCP servers configured yet." })}</p>
          <p className="mt-1 text-xs">
            {t("settings.mcpEmptyHint", {
              defaultValue: "Add a stdio command or a remote SSE / streamable HTTP endpoint to extend the agent's tools.",
            })}
          </p>
        </div>
      ) : null}

      <div className="grid gap-2">
        {data.mcp_servers.map((server) => (
          <article key={server.name} className="min-w-0 rounded-md border bg-background/60 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-mono text-sm font-semibold">{server.name}</h4>
                  <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {server.transport}
                  </span>
                  {server.has_auth && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                      OAuth
                    </span>
                  )}
                </div>
                <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                  {server.transport === "stdio" ? server.command : server.url}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => startEdit(server)}
                  disabled={!data.writable || saving}
                  aria-label={t("settings.mcpEdit", { defaultValue: "Edit {{name}}", name: server.name })}
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(server)}
                  disabled={!data.writable || saving}
                  aria-label={t("settings.mcpRemove", { defaultValue: "Remove {{name}}", name: server.name })}
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{t("settings.mcpToolsCount", { defaultValue: "{{count}} tools", count: server.enabled_tools.length })}</span>
              {server.env_keys.length > 0 && (
                <span>{t("settings.mcpEnvKeys", { defaultValue: "Env: {{keys}}", keys: server.env_keys.join(", ") })}</span>
              )}
              {server.header_keys.length > 0 && (
                <span>{t("settings.mcpHeaderKeys", { defaultValue: "Headers: {{keys}}", keys: server.header_keys.join(", ") })}</span>
              )}
            </div>
          </article>
        ))}
      </div>

      {editing && (
        <form onSubmit={submit} className="rounded-lg border border-primary/25 bg-primary/5 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="font-semibold">
              {editing === "__new__"
                ? t("settings.mcpAddTitle", { defaultValue: "Add MCP server" })
                : t("settings.mcpEditTitle", { defaultValue: "Edit {{name}}", name: editing })}
            </h4>
            <button type="button" onClick={close} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("common.close", { defaultValue: "Close" })}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              {t("settings.mcpName", { defaultValue: "Server name" })}
              <input
                className={fieldClass}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                disabled={editing !== "__new__"}
                placeholder="my-server"
                required
              />
            </label>
            <label className={labelClass}>
              {t("settings.mcpTransport", { defaultValue: "Transport" })}
              <select
                className={fieldClass}
                value={form.transport}
                onChange={(event) => setForm({ ...form, transport: event.target.value as ServerForm["transport"] })}
              >
                <option value="stdio">{t("settings.mcpTransportStdio", { defaultValue: "stdio (server command)" })}</option>
                <option value="sse">{t("settings.mcpTransportSse", { defaultValue: "SSE (legacy HTTP)" })}</option>
                <option value="streamableHttp">{t("settings.mcpTransportHttp", { defaultValue: "Streamable HTTP" })}</option>
              </select>
            </label>

            {form.transport === "stdio" ? (
              <>
                <label className={labelClass}>
                  {t("settings.mcpCommand", { defaultValue: "Command" })}
                  <input className={fieldClass} value={form.command} onChange={(event) => setForm({ ...form, command: event.target.value })} placeholder="uvx" required />
                </label>
                <label className={labelClass}>
                  {t("settings.mcpTimeout", { defaultValue: "Tool timeout (seconds)" })}
                  <input className={fieldClass} type="number" min={0.1} step={0.1} value={form.toolTimeout} onChange={(event) => setForm({ ...form, toolTimeout: event.target.value })} />
                </label>
                <label className={cn(labelClass, "sm:col-span-2")}>
                  {t("settings.mcpArgs", { defaultValue: "Arguments (one per line)" })}
                  <textarea className={fieldClass} rows={3} value={form.args} onChange={(event) => setForm({ ...form, args: event.target.value })} placeholder={"my-mcp-server\n--read-only"} />
                </label>
                <label className={cn(labelClass, "sm:col-span-2")}>
                  {t("settings.mcpEnv", { defaultValue: "Environment (KEY=value, one per line)" })}
                  <textarea className={fieldClass} rows={2} value={form.env} onChange={(event) => setForm({ ...form, env: event.target.value })} placeholder="API_KEY=…" />
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {t("settings.mcpSecretHint", { defaultValue: "Existing values stay hidden and are preserved unless replaced." })}
                  </span>
                </label>
              </>
            ) : (
              <>
                <label className={cn(labelClass, "sm:col-span-2")}>
                  {t("settings.mcpUrl", { defaultValue: "Endpoint URL" })}
                  <input className={fieldClass} type="url" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://example.com/mcp" required />
                </label>
                <label className={labelClass}>
                  {t("settings.mcpTimeout", { defaultValue: "Tool timeout (seconds)" })}
                  <input className={fieldClass} type="number" min={0.1} step={0.1} value={form.toolTimeout} onChange={(event) => setForm({ ...form, toolTimeout: event.target.value })} />
                </label>
                <label className={cn(labelClass, "sm:col-span-2")}>
                  {t("settings.mcpHeaders", { defaultValue: "HTTP headers (KEY=value, one per line)" })}
                  <textarea className={fieldClass} rows={2} value={form.headers} onChange={(event) => setForm({ ...form, headers: event.target.value })} placeholder="Authorization=Bearer …" />
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {t("settings.mcpSecretHint", { defaultValue: "Existing values stay hidden and are preserved unless replaced." })}
                  </span>
                </label>
              </>
            )}

            <label className={cn(labelClass, "sm:col-span-2")}>
              {t("settings.mcpEnabledTools", { defaultValue: "Allowed tools (comma-separated, * for all)" })}
              <input className={fieldClass} value={form.enabledTools} onChange={(event) => setForm({ ...form, enabledTools: event.target.value })} placeholder="*" />
            </label>
            {existing?.env_keys.length ? (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                {t("settings.mcpExistingEnv", {
                  defaultValue: "Configured environment keys: {{keys}}. Leave the field blank to keep their values.",
                  keys: existing.env_keys.join(", "),
                })}
              </p>
            ) : null}
            {existing?.header_keys.length ? (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                {t("settings.mcpExistingHeaders", {
                  defaultValue: "Configured header keys: {{keys}}. Leave the field blank to keep their values.",
                  keys: existing.header_keys.join(", "),
                })}
              </p>
            ) : null}
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} className="min-h-11 rounded-md border px-3 py-2 text-sm text-muted-foreground hover:bg-muted md:min-h-0">
              {t("common.cancel", { defaultValue: "Cancel" })}
            </button>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 md:min-h-0">
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {saving ? t("settings.saving", { defaultValue: "Saving…" }) : t("settings.mcpSave", { defaultValue: "Save server" })}
            </button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={t("settings.mcpRemoveTitle", { defaultValue: "Remove MCP server?" })}
        description={t("settings.mcpRemoveDesc", {
          defaultValue: "The server will be removed from the agent configuration. Its stored credentials will no longer be used.",
        })}
        confirmLabel={t("settings.mcpRemoveConfirm", { defaultValue: "Remove server" })}
        cancelLabel={t("common.cancel", { defaultValue: "Cancel" })}
        tone="destructive"
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void remove()}
        confirmDisabled={Boolean(removing)}
      />
    </section>
  );
}
