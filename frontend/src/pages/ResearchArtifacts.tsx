import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Download, FilePlus2, Loader2, RefreshCw, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  api,
  type ResearchArtifactRevision,
  type ResearchArtifactComparison,
  type ResearchArtifactExport,
  type ResearchArtifactSaveResult,
  type SaveResearchArtifactRequest,
} from "@/lib/api";

interface ArtifactForm {
  artifact_id?: string;
  subject: string;
  universe: string;
  content: string;
  data_as_of: string;
  verification_status: string;
  completeness: string;
  hypothesis_id: string;
  goal_id: string;
  session_id: string;
  run_id: string;
  newEvidence: string;
  existingEvidence?: ResearchArtifactRevision["evidence"];
}

function blankForm(): ArtifactForm {
  const today = new Date();
  return {
    subject: "",
    universe: "",
    content: "",
    data_as_of: [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-"),
    verification_status: "unverified",
    completeness: "complete",
    hypothesis_id: "",
    goal_id: "",
    session_id: "",
    run_id: "",
    newEvidence: "",
  };
}

function revisionForm(revision: ResearchArtifactRevision): ArtifactForm {
  return {
    artifact_id: revision.artifact_id,
    subject: revision.subject,
    universe: revision.universe,
    content: revision.content,
    data_as_of: revision.data_as_of,
    verification_status: revision.verification_status,
    completeness: revision.completeness,
    hypothesis_id: revision.hypothesis_id || "",
    goal_id: revision.goal_id || "",
    session_id: revision.session_id || "",
    run_id: revision.run_id || "",
    newEvidence: "",
    existingEvidence: revision.evidence,
  };
}

function evidenceFromText(text: string): Array<Record<string, unknown>> {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((source_uri) => ({ source_uri }));
}

function downloadExport(exported: ResearchArtifactExport) {
  const url = URL.createObjectURL(new Blob([exported.content], { type: exported.media_type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = exported.filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ResearchArtifacts() {
  const { t } = useTranslation();
  const [artifacts, setArtifacts] = useState<ResearchArtifactRevision[]>([]);
  const [detail, setDetail] = useState<{ artifact: ResearchArtifactRevision; revisions: ResearchArtifactRevision[] } | null>(null);
  const [form, setForm] = useState<ArtifactForm>(blankForm);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<"json" | "markdown" | null>(null);
  const [comparisonExporting, setComparisonExporting] = useState<"json" | "markdown" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [compareFrom, setCompareFrom] = useState("");
  const [compareTo, setCompareTo] = useState("");
  const [comparison, setComparison] = useState<ResearchArtifactComparison | null>(null);
  const [comparing, setComparing] = useState(false);
  const comparisonRequest = useRef(0);
  const detailRequest = useRef(0);

  async function loadArtifacts(search = "") {
    setLoading(true);
    setError(null);
    try {
      const result = await api.searchResearchArtifacts(search ? { query: search } : {});
      setArtifacts(result.artifacts);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("researchArtifacts.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadArtifacts();
  }, []);

  async function openArtifact(artifactId: string) {
    const requestId = ++detailRequest.current;
    comparisonRequest.current += 1;
    setDetail(null);
    setComparison(null);
    setComparing(false);
    setError(null);
    try {
      const result = await api.getResearchArtifact(artifactId);
      if (detailRequest.current !== requestId) return;
      setDetail(result);
      setCompareFrom(result.revisions[1]?.revision_id ?? result.revisions[0]?.revision_id ?? "");
      setCompareTo(result.revisions[0]?.revision_id ?? "");
    } catch (err) {
      if (detailRequest.current === requestId) {
        setError(err instanceof Error ? err.message : t("researchArtifacts.loadError"));
      }
    }
  }

  async function compareSelectedRevisions() {
    if (!detail || !compareFrom || !compareTo) return;
    const requestId = ++comparisonRequest.current;
    setComparing(true);
    setComparison(null);
    setError(null);
    try {
      const result = await api.compareResearchArtifactRevisions(detail.artifact.artifact_id, compareFrom, compareTo);
      if (comparisonRequest.current === requestId) setComparison(result.comparison);
    } catch (err) {
      if (comparisonRequest.current === requestId) {
        setError(err instanceof Error ? err.message : t("researchArtifacts.compareError"));
      }
    } finally {
      if (comparisonRequest.current === requestId) setComparing(false);
    }
  }

  function update<Key extends keyof ArtifactForm>(key: Key, value: ArtifactForm[Key]) {
    setForm((current) => ({
      ...current, [key]: value,
      ...(current.artifact_id && ["content", "data_as_of", "newEvidence"].includes(key)
        ? { verification_status: "unverified" } : {}),
    }));
  }

  async function exportArtifact(format: "json" | "markdown") {
    if (!detail) return;
    setExporting(format);
    setError(null);
    try {
      const exported = await api.exportResearchArtifact(detail.artifact.artifact_id, format);
      downloadExport(exported);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("researchArtifacts.exportError"));
    } finally {
      setExporting(null);
    }
  }

  async function exportComparison(format: "json" | "markdown") {
    if (!detail || !compareFrom || !compareTo) return;
    setComparisonExporting(format);
    setError(null);
    try {
      const exported = await api.exportResearchArtifactComparison(detail.artifact.artifact_id, compareFrom, compareTo, format);
      downloadExport(exported);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("researchArtifacts.exportError"));
    } finally {
      setComparisonExporting(null);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const newEvidence = evidenceFromText(form.newEvidence);
      const body: SaveResearchArtifactRequest = {
        artifact_id: form.artifact_id,
        subject: form.subject,
        universe: form.universe,
        content: form.content,
        data_as_of: form.data_as_of,
        verification_status: form.verification_status,
        completeness: form.completeness,
        hypothesis_id: form.hypothesis_id || undefined,
        goal_id: form.goal_id || undefined,
        session_id: form.session_id || undefined,
        run_id: form.run_id || undefined,
      };
      if (form.existingEvidence || newEvidence.length) {
        body.evidence = [...(form.existingEvidence || []), ...newEvidence];
      }
      const result: ResearchArtifactSaveResult = await api.saveResearchArtifact(body);
      const id = result.revision.revision_id;
      setNotice(t(result.created ? "researchArtifacts.createdNotice" : "researchArtifacts.idempotentNotice", { id }));
      setForm(revisionForm(result.revision));
      await Promise.all([loadArtifacts(query.trim()), openArtifact(result.revision.artifact_id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("researchArtifacts.saveError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <PageHeader
          title={t("researchArtifacts.title")}
          description={t("researchArtifacts.subtitle")}
          actions={
            <>
              <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-border/60 bg-card px-3.5 py-2 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted md:min-h-9" onClick={() => setForm(blankForm())}>
                <FilePlus2 aria-hidden="true" className="me-2 inline h-4 w-4" />{t("researchArtifacts.newResearch")}
              </button>
              <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-border/60 bg-card px-3.5 py-2 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50 md:min-h-9" disabled={loading} onClick={() => void loadArtifacts(query.trim())}>
                <RefreshCw aria-hidden="true" className={`me-2 inline h-4 w-4 ${loading ? "animate-spin" : ""}`} />{t("reports.refresh")}
              </button>
            </>
          }
        />

        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void loadArtifacts(query.trim()); }}>
          <label className="relative flex-1">
            <Search aria-hidden="true" className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input className="w-full rounded-full border border-border/60 bg-background py-2 ps-10 pe-4 text-sm transition-[border-color,box-shadow] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("researchArtifacts.searchPlaceholder")} />
          </label>
          <button type="submit" className="rounded-full border border-border/60 bg-card px-4 py-2 text-sm shadow-sm transition-[background-color,border-color] duration-150 ease-out hover:bg-muted">{t("alphaZoo.search")}</button>
        </form>

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive">{error}</div>}
        {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm leading-relaxed">{notice}</div>}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
          <div className="space-y-4">
            {loading && <div className="flex justify-center p-10"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-muted-foreground" /></div>}
            {!loading && artifacts.length === 0 && (
              <section className="rounded-xl border border-dashed border-border/70 p-10 text-center">
                <h2 className="font-serif text-xl leading-tight tracking-[-0.01em]">{t("researchArtifacts.emptyTitle")}</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{t("researchArtifacts.emptyHint")}</p>
              </section>
            )}
            {artifacts.map((item) => (
              <button key={item.artifact_id} type="button" onClick={() => void openArtifact(item.artifact_id)} className="w-full rounded-xl border border-border/60 bg-card p-4 text-start shadow-sm transition-[background-color,border-color,transform] duration-200 ease-out hover:-translate-y-px hover:border-border hover:bg-muted/30">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-serif text-lg leading-tight tracking-[-0.01em]">{item.subject}</h2>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">r{item.revision_number}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {item.universe && <span>{item.universe}</span>}
                  <span>{t("researchArtifacts.dataAsOf")}: {item.data_as_of}</span>
                  <span>{t("researchArtifacts.verification")}: {item.verification_status}</span>
                </div>
                {item.evidence_missing && <div className="mt-2.5 flex items-center gap-1.5 text-xs text-amber-600"><AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />{t("researchArtifacts.evidenceMissing")}</div>}
              </button>
            ))}

            {detail && (
              <section className="rounded-xl border border-border/60 bg-card p-4 shadow-sm sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl leading-tight tracking-[-0.01em]">{detail.artifact.subject}</h2>
                    <p className="mt-1.5 break-all font-mono text-[11px] tabular-nums text-muted-foreground">{detail.artifact.artifact_id}</p>
                  </div>
                  <button type="button" className="shrink-0 rounded-full border border-transparent px-3 py-1.5 text-sm text-muted-foreground transition-[background-color,border-color,color] duration-150 ease-out hover:border-border/60 hover:bg-muted/40 hover:text-foreground" onClick={() => {
                    detailRequest.current += 1;
                    comparisonRequest.current += 1;
                    setComparing(false);
                    setComparison(null);
                    setDetail(null);
                  }}>{t("researchArtifacts.close")}</button>
                </div>
                <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-muted/20 p-3.5 font-sans text-sm leading-relaxed">{detail.artifact.content}</pre>
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer rounded-lg px-1 py-1 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground">{t("researchArtifacts.evidence")}</summary>
                  <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-muted/20 p-3 font-mono text-xs leading-relaxed">{JSON.stringify(detail.artifact.evidence, null, 2)}</pre>
                </details>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted" onClick={() => setForm(revisionForm(detail.artifact))}>{t("researchArtifacts.revise")}</button>
                  <button type="button" className="inline-flex items-center rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50" disabled={exporting !== null} onClick={() => void exportArtifact("json")}>
                    <Download aria-hidden="true" className="me-1.5 inline h-4 w-4" />{exporting === "json" ? t("researchArtifacts.exporting") : t("researchArtifacts.exportJson")}
                  </button>
                  <button type="button" className="inline-flex items-center rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50" disabled={exporting !== null} onClick={() => void exportArtifact("markdown")}>
                    <Download aria-hidden="true" className="me-1.5 inline h-4 w-4" />{exporting === "markdown" ? t("researchArtifacts.exporting") : t("researchArtifacts.exportMarkdown")}
                  </button>
                </div>
                {detail.revisions.length > 1 && (
                  <div className="mt-4 rounded-lg border border-border/60 bg-muted/20 p-3.5 text-sm">
                    <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{t("researchArtifacts.compareTitle")}</h3>
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <label className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.fromRevision")}
                        <select className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-2.5 py-2 text-sm text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={compareFrom} onChange={(event) => {
                          setCompareFrom(event.target.value);
                          comparisonRequest.current += 1;
                          setComparing(false);
                          setComparison(null);
                        }}>
                          {detail.revisions.map((revision) => <option key={revision.revision_id} value={revision.revision_id}>r{revision.revision_number} · {revision.data_as_of}</option>)}
                        </select>
                      </label>
                      <label className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.toRevision")}
                        <select className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-2.5 py-2 text-sm text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={compareTo} onChange={(event) => {
                          setCompareTo(event.target.value);
                          comparisonRequest.current += 1;
                          setComparing(false);
                          setComparison(null);
                        }}>
                          {detail.revisions.map((revision) => <option key={revision.revision_id} value={revision.revision_id}>r{revision.revision_number} · {revision.data_as_of}</option>)}
                        </select>
                      </label>
                      <button type="button" className="self-end rounded-full border border-border/60 bg-card px-4 py-2 shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50" disabled={comparing || !compareFrom || !compareTo} onClick={() => void compareSelectedRevisions()}>
                        {comparing ? t("researchArtifacts.comparing") : t("researchArtifacts.compareAction")}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{t("researchArtifacts.comparisonOnly")}</p>
                    {comparison && (
                      <div className="mt-3.5 space-y-4 border-t border-border/60 pt-3.5">
                        {!comparison.content.changed && !comparison.evidence.changed && Object.keys(comparison.metadata).length === 0 && (
                          <p className="text-muted-foreground">{t("researchArtifacts.noChanges")}</p>
                        )}
                        {comparison.content.changed && (
                          <section>
                            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.content")}</h4>
                            <pre className="mt-1.5 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-background/60 p-2.5 font-mono text-xs leading-relaxed">{comparison.content.diff.join("\n")}</pre>
                            {comparison.content.truncated && <p className="mt-1 text-xs text-amber-600">{t("researchArtifacts.compareTruncated")}</p>}
                          </section>
                        )}
                        {comparison.evidence.changed && (
                          <section>
                            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.evidence")}</h4>
                            <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-background/60 p-2.5 font-mono text-xs leading-relaxed">{JSON.stringify(comparison.evidence, null, 2)}</pre>
                          </section>
                        )}
                        {Object.keys(comparison.metadata).length > 0 && (
                          <section>
                            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.metadataChanges")}</h4>
                            <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-background/60 p-2.5 font-mono text-xs leading-relaxed">{JSON.stringify(comparison.metadata, null, 2)}</pre>
                          </section>
                        )}
                        <div className="flex flex-wrap gap-2 border-t border-border/60 pt-3.5">
                          <button type="button" className="inline-flex items-center rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50" disabled={comparisonExporting !== null} onClick={() => void exportComparison("json")}>
                            <Download aria-hidden="true" className="me-1.5 inline h-4 w-4" />{comparisonExporting === "json" ? t("researchArtifacts.exporting") : t("researchArtifacts.exportComparisonJson")}
                          </button>
                          <button type="button" className="inline-flex items-center rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-sm shadow-sm transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-muted disabled:opacity-50" disabled={comparisonExporting !== null} onClick={() => void exportComparison("markdown")}>
                            <Download aria-hidden="true" className="me-1.5 inline h-4 w-4" />{comparisonExporting === "markdown" ? t("researchArtifacts.exporting") : t("researchArtifacts.exportComparisonMarkdown")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <h3 className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{t("researchArtifacts.history")}</h3>
                <div className="mt-3 space-y-2">
                  {detail.revisions.map((revision) => (
                    <details key={revision.revision_id} className="rounded-lg border border-border/60 bg-muted/10 p-3 text-sm">
                      <summary className="cursor-pointer font-mono text-[11px] tabular-nums text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground">r{revision.revision_number} · {revision.data_as_of} · {revision.created_at}</summary>
                      <pre className="mt-3 whitespace-pre-wrap font-sans leading-relaxed text-foreground/90">{revision.content}</pre>
                      <p className="mt-2 font-mono text-[11px] tabular-nums text-muted-foreground">{t("researchArtifacts.verification")}: {revision.verification_status}</p>
                      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-background/60 p-2.5 font-mono text-xs leading-relaxed">{JSON.stringify(revision.evidence, null, 2)}</pre>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>

          <form className="h-fit space-y-4 rounded-xl border border-border/60 bg-card p-4 shadow-sm sm:p-5" onSubmit={(event) => void save(event)}>
            <h2 className="font-serif text-xl leading-tight tracking-[-0.01em]">{t(form.artifact_id ? "researchArtifacts.formTitleRevision" : "researchArtifacts.formTitleNew")}</h2>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.subject")}
              <input required className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none disabled:opacity-60" disabled={Boolean(form.artifact_id)} value={form.subject} onChange={(event) => update("subject", event.target.value)} />
            </label>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.universe")}
              <input className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none disabled:opacity-60" disabled={Boolean(form.artifact_id)} value={form.universe} onChange={(event) => update("universe", event.target.value)} />
            </label>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.dataAsOf")}
              <input required className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form.data_as_of} onChange={(event) => update("data_as_of", event.target.value)} />
            </label>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.content")}
              <textarea required rows={7} className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form.content} onChange={(event) => update("content", event.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.verification")}
                <input className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form.verification_status} onChange={(event) => update("verification_status", event.target.value)} />
              </label>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.completeness")}
                <input className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form.completeness} onChange={(event) => update("completeness", event.target.value)} />
              </label>
            </div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{t("researchArtifacts.additionalEvidence")}
              <textarea rows={3} className="mt-1.5 w-full rounded-lg border border-border/60 bg-background px-3 py-2 font-mono text-xs normal-case tracking-normal text-foreground transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form.newEvidence} onChange={(event) => update("newEvidence", event.target.value)} />
            </label>
            <details className="border-t border-border/60 pt-3 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground md:min-h-0">{t("researchArtifacts.optionalLinks")}</summary>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {(["hypothesis_id", "goal_id", "session_id", "run_id"] as const).map((key) => (
                  <input key={key} aria-label={t(`researchArtifacts.${key}`)} placeholder={t(`researchArtifacts.${key}`)} className="rounded-lg border border-border/60 bg-background px-3 py-2 text-sm transition-[border-color] duration-150 ease-out focus:border-brand/60 focus:outline-none" value={form[key]} onChange={(event) => update(key, event.target.value)} />
                ))}
              </div>
            </details>
            <button type="submit" disabled={saving} className="min-h-11 w-full rounded-full bg-signal px-4 py-2 text-sm font-medium text-signal-foreground shadow-sm transition-[background-color,opacity,transform] duration-150 ease-out hover:bg-signal-hover active:scale-[0.995] disabled:opacity-50 md:min-h-0">
              {saving ? t("researchArtifacts.saving") : t("researchArtifacts.save")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
