import { useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Cable, Check, Loader2, Pencil, Plug, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { api, type McpProbeResult, type McpServerDraft } from "@/lib/api";
import {
  deleteMcpServer,
  upsertMcpServer,
  type ExtensionMcpServer,
  type ExtensionsResponse,
  type McpServerInput,
} from "@/lib/extensionsApi";
import { cn } from "@/lib/utils";

const fieldClass =
  "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60";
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

/** Sources offered as one-click examples under the quick-add field. */
const QUICK_PRESETS: { id: string; label: string; source: string }[] = [
  { id: "luxalgo", label: "LuxAlgo", source: "https://github.com/LuxAlgo/luxalgo-mcp-server.git" },
  { id: "fetch", label: "Fetch", source: "uvx mcp-server-fetch" },
  { id: "filesystem", label: "Filesystem", source: "npx -y @modelcontextprotocol/server-filesystem" },
];

/** Turn a resolved draft into the editable form fields. */
function draftToForm(draft: McpServerDraft): ServerForm {
  return {
    name: draft.name,
    transport: draft.transport,
    command: draft.command,
    args: draft.args.join("\n"),
    url: draft.url,
    env: draft.env_keys.map((key) => `${key}=`).join("\n"),
    headers: draft.header_keys.map((key) => `${key}=`).join("\n"),
    enabledTools: "*",
    toolTimeout: String(draft.tool_timeout),
  };
}

/** The draft, plus any alternative ways the resolver found to run it. */
function draftOptions(draft: McpServerDraft): McpServerDraft[] {
  return [draft, ...(draft.alternatives ?? [])];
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
  const [quickSource, setQuickSource] = useState("");
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<McpServerDraft[]>([]);
  const [draftIndex, setDraftIndex] = useState(0);
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<McpProbeResult | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const existing = data.mcp_servers.find((server) => server.name === editing);
  const activeDraft = drafts[draftIndex];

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

  const resolveSource = async (source: string) => {
    const text = source.trim();
    if (!text) return;
    setQuickLoading(true);
    setQuickError(null);
    setProbe(null);
    try {
      const draft = await api.resolveMcpSource(text);
      setDrafts(draftOptions(draft));
      setDraftIndex(0);
    } catch (err) {
      setDrafts([]);
      setQuickError(err instanceof Error ? err.message : String(err));
    } finally {
      setQuickLoading(false);
    }
  };

  const draftInput = (draft: McpServerDraft): McpServerInput => ({
    transport: draft.transport,
    command: draft.command,
    args: draft.args,
    url: draft.url,
    env: {},
    headers: {},
    enabled_tools: ["*"],
    tool_timeout: draft.tool_timeout,
  });

  const testDraft = async (draft: McpServerDraft) => {
    setProbing(true);
    setProbe(null);
    try {
      setProbe(await api.testMcpServer(draftInput(draft)));
    } catch (err) {
      setProbe({
        ok: false,
        tools: [],
        tool_count: 0,
        error: err instanceof Error ? err.message : String(err),
        elapsed_ms: 0,
      });
    } finally {
      setProbing(false);
    }
  };

  const useDraft = (draft: McpServerDraft) => {
    setEditing("__new__");
    setForm(draftToForm(draft));
    setError(null);
    // the form renders below the list; bring it into view so the next click is obvious
    window.setTimeout(() => formRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 0);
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
            <Cable className="h-4 w-4 text-brand" />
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

      <div className="rounded-lg border border-brand/25 bg-brand/5 p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
          <h4 className="text-sm font-semibold">
            {t("settings.mcpQuickAdd", { defaultValue: "Add one from a link" })}
          </h4>
        </div>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          {t("settings.mcpQuickAddDesc", {
            defaultValue:
              "Paste a GitHub repository, a hosted MCP endpoint, a launch command such as npx or uvx, or a server JSON block. The form below opens with what was found, and you can test the connection before saving.",
          })}
        </p>
        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void resolveSource(quickSource);
          }}
        >
          <input
            className={fieldClass}
            value={quickSource}
            onChange={(event) => setQuickSource(event.target.value)}
            placeholder="https://github.com/LuxAlgo/luxalgo-mcp-server.git"
            aria-label={t("settings.mcpQuickAddField", { defaultValue: "MCP server link, command, or JSON" })}
            spellCheck={false}
          />
          <button
            type="submit"
            disabled={quickLoading || !quickSource.trim()}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0"
          >
            {quickLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("settings.mcpQuickAddFind", { defaultValue: "Find server" })}
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>{t("settings.mcpQuickAddTry", { defaultValue: "Try:" })}</span>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setQuickSource(preset.source);
                void resolveSource(preset.source);
              }}
              className="rounded-full border px-2.5 py-1 transition hover:bg-muted hover:text-foreground"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {quickError && (
          <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {quickError}
          </p>
        )}

        {activeDraft && (
          <div className="mt-3 space-y-2">
            {drafts.length > 1 && (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {drafts.map((draft, index) => (
                  <button
                    key={`${draft.name}-${index}`}
                    type="button"
                    onClick={() => {
                      setDraftIndex(index);
                      setProbe(null);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition",
                      index === draftIndex ? "border-brand/50 bg-brand/10 text-foreground" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {draft.transport === "stdio" ? draft.command : t("settings.mcpQuickAddHosted", { defaultValue: "hosted" })}
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-md border bg-background/70 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold">{activeDraft.name}</span>
                <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {activeDraft.transport}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                {activeDraft.transport === "stdio"
                  ? [activeDraft.command, ...activeDraft.args].join(" ")
                  : activeDraft.url}
              </p>
              {activeDraft.notes.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {activeDraft.notes.map((note) => (
                    <li key={note}>· {note}</li>
                  ))}
                </ul>
              )}
              {(activeDraft.env_keys.length > 0 || activeDraft.header_keys.length > 0) && (
                <p className="mt-2 text-xs text-warning">
                  {t("settings.mcpQuickAddSecrets", {
                    defaultValue: "Fill in these keys in the form before saving: {{keys}}",
                    keys: [...activeDraft.env_keys, ...activeDraft.header_keys].join(", "),
                  })}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void testDraft(activeDraft)}
                  disabled={probing || !data.writable}
                  className="inline-flex min-h-9 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition hover:bg-muted disabled:opacity-50"
                >
                  {probing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plug className="h-3.5 w-3.5" aria-hidden="true" />}
                  {t("settings.mcpTest", { defaultValue: "Test connection" })}
                </button>
                <button
                  type="button"
                  onClick={() => useDraft(activeDraft)}
                  disabled={!data.writable}
                  className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("settings.mcpQuickAddUse", { defaultValue: "Fill the form" })}
                </button>
              </div>

              {probe && (
                <div className={cn("mt-2 rounded-md border p-2 text-xs", probe.ok ? "border-success/30 bg-success/10" : "border-destructive/30 bg-destructive/10")} role="status">
                  {probe.ok ? (
                    <>
                      <p className="font-medium text-success">
                        {t("settings.mcpTestOk", {
                          defaultValue: "Connected — {{count}} tools in {{seconds}} s",
                          count: probe.tool_count,
                          seconds: (probe.elapsed_ms / 1000).toFixed(1),
                        })}
                      </p>
                      {probe.tools.length > 0 && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-muted-foreground">
                            {t("settings.mcpTestList", { defaultValue: "Show tool names" })}
                          </summary>
                          <p className="mt-1 break-words font-mono text-[11px] text-muted-foreground">
                            {probe.tools.slice(0, 60).map((tool) => tool.name).join(", ")}
                            {probe.tools.length > 60 ? " …" : ""}
                          </p>
                        </details>
                      )}
                    </>
                  ) : (
                    <p className="text-destructive">{probe.error}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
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
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] text-brand">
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
        <form ref={formRef} onSubmit={submit} className="rounded-lg border border-brand/25 bg-brand/5 p-4">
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
