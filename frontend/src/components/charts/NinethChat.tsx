import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Brain, Loader2, SendHorizontal, Wrench } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSSE } from "@/hooks/useSSE";
import EnhancedMarkdown from "@/components/chat/EnhancedMarkdown";
import { ModelEffortControls } from "@/components/chat/ModelEffortControls";
import { cn } from "@/lib/utils";

/**
 * Nineth — the workspace's own quant, docked beside the charts.
 *
 * A slim chat that shares the agent's sessions API: a message sent here is a
 * real session message, streamed through the same SSE feed the chat page
 * reads, with the tool activity summarized instead of dramatized. The full
 * experience (tools, cards, document previews) stays one click away in the
 * chat page, which opens the same session.
 */

interface NinethMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Compact tool summary rows while a reply is being produced. */
  tools?: { tool: string; status: "running" | "ok" | "error" }[];
}

let messageId = 0;
const nextId = () => `n${++messageId}`;

const SUGGESTIONS = [
  "charts.nineth.suggestion1",
  "charts.nineth.suggestion2",
  "charts.nineth.suggestion3",
] as const;

export function NinethChat() {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<NinethMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sessionIdRef = useRef<string | null>(null);
  const streamTextRef = useRef("");
  const listRef = useRef<HTMLDivElement>(null);
  const { connect, disconnect } = useSSE();

  useEffect(() => () => disconnect(), [disconnect]);

  const scrollToEnd = useCallback(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, []);

  const upsertAssistant = useCallback((text: string) => {
    setMessages((current) => {
      const last = current[current.length - 1];
      if (last?.role === "assistant") {
        return [...current.slice(0, -1), { ...last, content: text }];
      }
      return [...current, { id: nextId(), role: "assistant", content: text }];
    });
    requestAnimationFrame(scrollToEnd);
  }, []);

  const noteTool = useCallback((tool: string, status: "running" | "ok" | "error") => {
    setMessages((current) => {
      const last = current[current.length - 1];
      if (last?.role !== "assistant") {
        return [...current, { id: nextId(), role: "assistant", content: "", tools: [{ tool, status }] }];
      }
      const tools = [...(last.tools ?? [])];
      const index = tools.findIndex((entry) => entry.tool === tool);
      if (index >= 0) tools[index] = { tool, status };
      else tools.push({ tool, status });
      return [...current.slice(0, -1), { ...last, tools }];
    });
    requestAnimationFrame(scrollToEnd);
  }, []);

  const openStream = useCallback((sid: string) => {
    streamTextRef.current = "";
    connect(api.sseUrl(sid), {
      text_delta: (d) => {
        streamTextRef.current += String(d.delta ?? "");
        upsertAssistant(streamTextRef.current);
      },
      tool_call: (d) => noteTool(String(d.tool ?? ""), "running"),
      tool_result: (d) => noteTool(String(d.tool ?? ""), d.status === "ok" ? "ok" : "error"),
      attempt_failed: () => {
        setBusy(false);
        upsertAssistant(streamTextRef.current || t("charts.nineth.runFailed"));
      },
      done: () => {
        setBusy(false);
        if (streamTextRef.current) upsertAssistant(streamTextRef.current);
      },
    });
  }, [connect, noteTool, t, upsertAssistant]);

  const send = useCallback(async (raw: string) => {
    const content = raw.trim();
    if (!content || busy) return;
    setInput("");
    setBusy(true);
    setMessages((current) => [...current, { id: nextId(), role: "user", content }]);
    requestAnimationFrame(scrollToEnd);
    try {
      if (!sessionIdRef.current) {
        const session = await api.createSession(t("charts.nineth.sessionTitle"));
        sessionIdRef.current = session.session_id;
      }
      await api.sendMessage(sessionIdRef.current, content);
      openStream(sessionIdRef.current);
    } catch (error) {
      setBusy(false);
      toast.error(error instanceof Error ? error.message : t("charts.nineth.runFailed"));
    }
  }, [busy, openStream, scrollToEnd, t]);

  const empty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        {empty ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <span className="text-3xl font-serif" aria-hidden="true">Ω</span>
            <p className="text-[17px] font-medium tracking-[-0.02em]">{t("charts.nineth.ready")}</p>
            <div className="mt-2 flex flex-col items-stretch gap-1.5">
              {SUGGESTIONS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => void send(t(key))}
                  className="rounded-xl border border-border/70 bg-card px-3 py-2 text-start text-[12.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {t(key)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "max-w-[95%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed",
                  message.role === "user"
                    ? "ms-auto bg-primary/10 text-foreground"
                    : "bg-muted/40 text-foreground",
                )}
              >
                {message.tools?.length ? (
                  <div className="mb-1.5 flex flex-wrap gap-1">
                    {message.tools.map((entry) => (
                      <span
                        key={entry.tool}
                        className="inline-flex items-center gap-1 rounded-md border border-border/60 px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                      >
                        {entry.status === "running"
                          ? <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                          : <Wrench className="h-2.5 w-2.5" aria-hidden="true" />}
                        {entry.tool}
                      </span>
                    ))}
                  </div>
                ) : null}
                {message.role === "assistant"
                  ? <EnhancedMarkdown content={message.content || (busy ? t("charts.nineth.thinking") : "")} remarkPlugins={null} components={null} />
                  : message.content}
              </div>
            ))}
            {busy && messages[messages.length - 1]?.role === "user" && (
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <Brain className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                {t("charts.nineth.thinking")}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 p-3">
        <form
          onSubmit={(event) => { event.preventDefault(); void send(input); }}
          className="rounded-2xl border border-border/70 bg-card p-1.5 focus-within:border-primary/50"
        >
          <textarea
            dir="auto"
            rows={2}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(input);
              }
            }}
            placeholder={t("charts.nineth.placeholder")}
            aria-label={t("charts.nineth.inputLabel")}
            className="max-h-32 w-full resize-none bg-transparent px-2 py-1 text-[13px] outline-none"
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <ModelEffortControls />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={t("charts.nineth.send")}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[11.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <SendHorizontal className="h-3 w-3" aria-hidden="true" />}
              {t("charts.nineth.send")}
            </button>
          </div>
        </form>
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[10.5px] text-muted-foreground/80">
          <span className="truncate">{t("charts.nineth.disclaimer")}</span>
          {sessionIdRef.current && (
            <Link
              to={`/agent/chat?session=${sessionIdRef.current}`}
              className="inline-flex shrink-0 items-center gap-1 transition-colors hover:text-foreground"
            >
              {t("charts.nineth.openFull")}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
