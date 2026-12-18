"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, Plus, Radar, Square, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { usePreferences } from "@/components/preferences";
import { getNicheById, JOAO_PESSOA_NEIGHBORHOODS, SERVICE_NICHES } from "@/lib/niches";
import type { LeadTag, NicheId } from "@/lib/types";

type ScanHistoryEntry = {
  id: string;
  label: string;
  added: number;
  duplicates: number;
  exhausted: boolean;
  at: string;
};

const SCAN_HISTORY_STORAGE_KEY = "prospector_scan_history_v1";

function loadScanHistory(): ScanHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed.slice(0, 6) as ScanHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveScanHistory(entries: ScanHistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, 6)));
  } catch {}
}

function DialogShell({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = usePreferences();

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-dialog-title"
    >
      <button
        type="button"
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="workspace-dialog-title" className="text-base font-bold">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-xs text-[var(--muted)]">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] transition hover:bg-[var(--bg-accent)]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}

export function ScannerModal({
  hasGooglePlacesKey,
  onClose,
  onRunScan,
}: {
  hasGooglePlacesKey: boolean;
  onClose: () => void;
  onRunScan: (payload: {
    niche: NicheId;
    city: string;
    neighborhood: string;
    customQuery: string;
    queryIndex?: number;
    pageToken?: string;
    campaignGroup: string;
    auditWebsites: boolean;
  }) => Promise<{
    createdCount: number;
    duplicates: number;
    nextPageToken: string | null;
    textQuery: string;
  } | null>;
}) {
  const { language, t } = usePreferences();
  const [niche, setNiche] = useState<NicheId | "all">("estetica");
  const [city, setCity] = useState("João Pessoa");
  const [neighborhood, setNeighborhood] = useState("");
  const [allJpNeighborhoods, setAllJpNeighborhoods] = useState(false);
  const [includeVariations, setIncludeVariations] = useState(false);
  const [customQuery, setCustomQuery] = useState("");
  const [campaignGroup, setCampaignGroup] = useState("");
  const [auditWebsites, setAuditWebsites] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    currentLabel: string;
    added: number;
    duplicates: number;
  } | null>(null);
  const [lastSingleResult, setLastSingleResult] = useState<{
    niche: NicheId;
    city: string;
    neighborhood: string;
    customQuery: string;
    campaignGroup: string;
    auditWebsites: boolean;
    page: number;
    addedTotal: number;
    duplicatesTotal: number;
    nextPageToken: string | null;
    textQuery: string;
  } | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(() => loadScanHistory());
  const cancelRef = useRef(false);

  const selectedNicheDef = niche === "all" ? null : getNicheById(niche);
  const effectiveVariations =
    niche !== "all" && !allJpNeighborhoods && !customQuery.trim() && includeVariations;
  const effectiveAllNeighborhoods = niche !== "all" && allJpNeighborhoods;

  const estimatedCalls =
    niche === "all"
      ? SERVICE_NICHES.length
      : effectiveAllNeighborhoods
        ? JOAO_PESSOA_NEIGHBORHOODS.length
        : effectiveVariations
          ? (selectedNicheDef?.placesQueries.length ?? 1)
          : 1;

  function appendHistory(entry: Omit<ScanHistoryEntry, "id" | "at">) {
    const next: ScanHistoryEntry[] = [
      {
        id: `scan-${Date.now()}`,
        at: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        ...entry,
      },
      ...history,
    ].slice(0, 6);
    setHistory(next);
    saveScanHistory(next);
  }

  function clearHistory() {
    setHistory([]);
    saveScanHistory([]);
  }

  async function runSinglePage(params: {
    niche: NicheId;
    city: string;
    neighborhood: string;
    customQuery: string;
    campaignGroup: string;
    auditWebsites: boolean;
    pageToken?: string;
    pageNumber: number;
    prevAdded: number;
    prevDuplicates: number;
  }) {
    setRunning(true);
    try {
      const res = await onRunScan({
        niche: params.niche,
        city: params.city,
        neighborhood: params.neighborhood,
        customQuery: params.customQuery,
        pageToken: params.pageToken,
        campaignGroup: params.campaignGroup,
        auditWebsites: params.auditWebsites,
      });
      if (!res) return;

      const addedTotal = params.prevAdded + res.createdCount;
      const duplicatesTotal = params.prevDuplicates + res.duplicates;
      setLastSingleResult({
        niche: params.niche,
        city: params.city,
        neighborhood: params.neighborhood,
        customQuery: params.customQuery,
        campaignGroup: params.campaignGroup,
        auditWebsites: params.auditWebsites,
        page: params.pageNumber,
        addedTotal,
        duplicatesTotal,
        nextPageToken: res.nextPageToken,
        textQuery: res.textQuery,
      });
      appendHistory({
        label: res.textQuery || `${params.niche} · ${params.neighborhood || params.city}`,
        added: res.createdCount,
        duplicates: res.duplicates,
        exhausted: !res.nextPageToken,
      });
      toast.success(
        `+${res.createdCount} ${t("scannerNewSuffix")} · ${res.duplicates} ${t("scannerDupSuffix")}`,
      );
    } finally {
      setRunning(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    cancelRef.current = false;
    setLastSingleResult(null);

    if (estimatedCalls === 1 && niche !== "all") {
      await runSinglePage({
        niche,
        city,
        neighborhood,
        customQuery,
        campaignGroup,
        auditWebsites,
        pageNumber: 1,
        prevAdded: 0,
        prevDuplicates: 0,
      });
      return;
    }

    type ScanStep = {
      niche: NicheId;
      neighborhood: string;
      queryIndex: number;
      label: string;
    };

    const steps: ScanStep[] = [];
    if (niche === "all") {
      for (const item of SERVICE_NICHES) {
        steps.push({
          niche: item.id,
          neighborhood,
          queryIndex: 0,
          label: language === "pt" ? item.labelPt : item.labelEn,
        });
      }
    } else if (effectiveAllNeighborhoods) {
      for (const nb of JOAO_PESSOA_NEIGHBORHOODS) {
        steps.push({
          niche,
          neighborhood: nb,
          queryIndex: 0,
          label: nb,
        });
      }
    } else if (effectiveVariations && selectedNicheDef) {
      selectedNicheDef.placesQueries.forEach((queryText, index) => {
        steps.push({
          niche,
          neighborhood,
          queryIndex: index,
          label: queryText,
        });
      });
    }

    setRunning(true);
    let totalAdded = 0;
    let totalDuplicates = 0;
    let completed = 0;

    try {
      for (const step of steps) {
        if (cancelRef.current) break;
        setProgress({
          done: completed,
          total: steps.length,
          currentLabel: step.label,
          added: totalAdded,
          duplicates: totalDuplicates,
        });

        const res = await onRunScan({
          niche: step.niche,
          city: effectiveAllNeighborhoods ? "João Pessoa" : city,
          neighborhood: step.neighborhood,
          customQuery: effectiveVariations ? "" : customQuery,
          queryIndex: step.queryIndex,
          campaignGroup,
          auditWebsites,
        });

        completed += 1;
        if (res) {
          totalAdded += res.createdCount;
          totalDuplicates += res.duplicates;
        }
        setProgress({
          done: completed,
          total: steps.length,
          currentLabel: step.label,
          added: totalAdded,
          duplicates: totalDuplicates,
        });
      }

      const batchLabel =
        niche === "all"
          ? `${t("scannerAllNiches")} · ${neighborhood || city}`
          : effectiveAllNeighborhoods
            ? `${selectedNicheDef?.labelPt ?? niche} · ${t("scannerAllJpNeighborhoods")}`
            : `${selectedNicheDef?.labelPt ?? niche} · ${neighborhood || city} (${steps.length}x)`;

      appendHistory({
        label: batchLabel,
        added: totalAdded,
        duplicates: totalDuplicates,
        exhausted: !cancelRef.current,
      });

      toast.success(
        `+${totalAdded} ${t("scannerNewSuffix")} · ${totalDuplicates} ${t("scannerDupSuffix")}`,
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <DialogShell title={t("scannerTitle")} description={t("scannerDesc")} onClose={onClose}>
      {!hasGooglePlacesKey ? (
        <div
          role="status"
          className="mb-4 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 text-xs leading-relaxed text-[var(--ink)]"
        >
          {t("scannerKeyMissing")}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <label className="block text-[11.5px] font-medium text-[var(--muted)]">
          {t("fieldNicheScanner")}
          <select
            value={niche}
            onChange={(e) => {
              const next = e.target.value as NicheId | "all";
              setNiche(next);
              setLastSingleResult(null);
              if (next === "all") {
                setAllJpNeighborhoods(false);
                setIncludeVariations(false);
              }
            }}
            className="control-select mt-1 w-full"
          >
            <option value="all">{t("scannerAllNiches")}</option>
            {SERVICE_NICHES.map((item) => (
              <option key={item.id} value={item.id}>
                {language === "pt" ? item.labelPt : item.labelEn}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldCity")}
            <input
              type="text"
              required
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setAllJpNeighborhoods(false);
                setLastSingleResult(null);
              }}
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldNeighborhood")}
            <input
              type="text"
              value={effectiveAllNeighborhoods ? t("scannerAllJpNeighborhoods") : neighborhood}
              disabled={effectiveAllNeighborhoods}
              onChange={(e) => {
                setNeighborhood(e.target.value);
                setAllJpNeighborhoods(false);
                setLastSingleResult(null);
              }}
              placeholder={t("fieldNeighborhoodPlaceholder")}
              className="control-input mt-1 disabled:opacity-65"
            />
          </label>
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--muted)]">{t("fieldJpShortcuts")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAllJpNeighborhoods(false);
                setNeighborhood("");
                setLastSingleResult(null);
              }}
              className={`rounded-md border px-2 py-0.5 text-[11.5px] font-semibold transition ${
                !effectiveAllNeighborhoods && !neighborhood.trim()
                  ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t("scannerWholeCity")}
            </button>
            {niche !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setCity("João Pessoa");
                  setNeighborhood("");
                  setAllJpNeighborhoods(true);
                  setIncludeVariations(false);
                  setLastSingleResult(null);
                }}
                className={`rounded-md border px-2 py-0.5 text-[11.5px] font-semibold transition ${
                  effectiveAllNeighborhoods
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {t("scannerAllJpNeighborhoods")}
              </button>
            ) : null}
            {JOAO_PESSOA_NEIGHBORHOODS.map((nb) => {
              const active = !effectiveAllNeighborhoods && neighborhood === nb && city === "João Pessoa";
              return (
                <button
                  key={nb}
                  type="button"
                  onClick={() => {
                    setCity("João Pessoa");
                    setAllJpNeighborhoods(false);
                    setNeighborhood(nb);
                    setLastSingleResult(null);
                  }}
                  className={`rounded-md border px-2 py-0.5 text-[11.5px] font-medium transition ${
                    active
                      ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {nb}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldCustomQuery")}
            <input
              type="text"
              value={customQuery}
              disabled={niche === "all"}
              onChange={(e) => {
                setCustomQuery(e.target.value);
                setLastSingleResult(null);
              }}
              placeholder={t("fieldCustomQueryPlaceholder")}
              className="control-input mt-1 disabled:opacity-55"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldGroup")}
            <input
              type="text"
              value={campaignGroup}
              onChange={(e) => setCampaignGroup(e.target.value)}
              placeholder="Jampa · Manaíra"
              className="control-input mt-1"
            />
          </label>
        </div>

        {niche !== "all" && !effectiveAllNeighborhoods && !customQuery.trim() ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink)]">
            <input
              type="checkbox"
              checked={includeVariations}
              onChange={(e) => {
                setIncludeVariations(e.target.checked);
                setLastSingleResult(null);
              }}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>{t("scannerAllVariations")}</span>
          </label>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink)]">
          <input
            type="checkbox"
            checked={auditWebsites}
            onChange={(e) => setAuditWebsites(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span>{t("fieldAuditFoundSites")}</span>
        </label>

        {progress ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[var(--ink)]">
                {progress.done}/{progress.total} · {progress.currentLabel}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                +{progress.added} · {progress.duplicates} dup
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-accent)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
          </div>
        ) : null}

        {lastSingleResult ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs">
            <div>
              <p className="font-semibold text-[var(--ink)] tabular-nums">
                {t("scannerPageLabel")} {lastSingleResult.page}/3 · +{lastSingleResult.addedTotal}{" "}
                {t("scannerNewSuffix")} · {lastSingleResult.duplicatesTotal}{" "}
                {t("scannerDupSuffix")}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                {lastSingleResult.nextPageToken ? t("scannerHasMore") : t("scannerExhausted")}
              </p>
            </div>
            {lastSingleResult.nextPageToken ? (
              <button
                type="button"
                disabled={running}
                onClick={() =>
                  void runSinglePage({
                    niche: lastSingleResult.niche,
                    city: lastSingleResult.city,
                    neighborhood: lastSingleResult.neighborhood,
                    customQuery: lastSingleResult.customQuery,
                    campaignGroup: lastSingleResult.campaignGroup,
                    auditWebsites: lastSingleResult.auditWebsites,
                    pageToken: lastSingleResult.nextPageToken ?? undefined,
                    pageNumber: lastSingleResult.page + 1,
                    prevAdded: lastSingleResult.addedTotal,
                    prevDuplicates: lastSingleResult.duplicatesTotal,
                  })
                }
                className="btn-primary min-h-8 px-3 text-xs"
              >
                <span>{t("scannerNextPage")}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 size={13} aria-hidden="true" />
                OK
              </span>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
            {estimatedCalls === 1
              ? t("scannerSingleCall")
              : `${estimatedCalls} ${t("scannerCallsEstimate")}`}
          </span>

          <div className="flex items-center gap-2">
            {running && estimatedCalls > 1 ? (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="btn-secondary"
              >
                <Square size={12} aria-hidden="true" />
                {t("scannerStop")}
              </button>
            ) : null}
            <button type="button" onClick={onClose} className="btn-secondary">
              {t("close")}
            </button>
            <button type="submit" disabled={running || !hasGooglePlacesKey} className="btn-primary">
              <Radar size={14} aria-hidden="true" />
              {running ? t("scannerRunning") : t("scannerRun")}
            </button>
          </div>
        </div>
      </form>

      {history.length > 0 ? (
        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {t("scannerHistoryTitle")}
            </p>
            <button
              type="button"
              onClick={clearHistory}
              className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
            >
              {t("scannerHistoryClear")}
            </button>
          </div>
          <ul className="mt-2 space-y-1.5 text-[11.5px]">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5"
              >
                <span className="truncate font-medium text-[var(--ink)]">{item.label}</span>
                <span className="shrink-0 font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
                  +{item.added} · {item.duplicates} dup · {item.at}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </DialogShell>
  );
}

export function NewLeadModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    niche: NicheId;
    city: string;
    neighborhood: string;
    phone: string;
    websiteUrl: string;
    instagramHandle: string;
    campaignGroup: string;
    notes: string;
    autoAudit: boolean;
  }) => Promise<void>;
}) {
  const { language, t } = usePreferences();
  const [name, setName] = useState("");
  const [niche, setNiche] = useState<NicheId>("estetica");
  const [city, setCity] = useState("João Pessoa");
  const [neighborhood, setNeighborhood] = useState("");
  const [phone, setPhone] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [campaignGroup, setCampaignGroup] = useState("");
  const [notes, setNotes] = useState("");
  const [autoAudit, setAutoAudit] = useState(true);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreate({
        name,
        niche,
        city,
        neighborhood,
        phone,
        websiteUrl,
        instagramHandle,
        campaignGroup,
        notes,
        autoAudit,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogShell title={t("newLeadTitle")} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <label className="block text-[11.5px] font-medium text-[var(--muted)]">
          {t("fieldNameOrPro")}
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Clínica Sorriso Manaíra"
            className="control-input mt-1"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldNicheShort")}
            <select
              value={niche}
              onChange={(e) => setNiche(e.target.value as NicheId)}
              className="control-select mt-1 w-full"
            >
              {SERVICE_NICHES.map((item) => (
                <option key={item.id} value={item.id}>
                  {language === "pt" ? item.labelPt : item.labelEn}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldPhone")}
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(83) 99999-9999"
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldWebsiteOptional")}
            <input
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder={t("fieldWebsitePlaceholder")}
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldInstagram")}
            <input
              type="text"
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
              placeholder="@handle"
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldNeighborhood")}
            <input
              type="text"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="Manaíra"
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldCity")}
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="control-input mt-1"
            />
          </label>
        </div>

        <label className="block text-[11.5px] font-medium text-[var(--muted)]">
          {t("fieldGroup")}
          <input
            type="text"
            value={campaignGroup}
            onChange={(e) => setCampaignGroup(e.target.value)}
            placeholder="Jampa · Manual"
            className="control-input mt-1"
          />
        </label>

        <label className="block text-[11.5px] font-medium text-[var(--muted)]">
          {t("fieldNotesShort")}
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="control-input mt-1"
          />
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={autoAudit}
            onChange={(e) => setAutoAudit(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span>{t("fieldAutoAuditOnCreate")}</span>
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t("close")}
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            <Plus size={14} aria-hidden="true" />
            {saving ? "..." : t("newLead")}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

export function CsvImportModal({
  onClose,
  onImport,
}: {
  onClose: () => void;
  onImport: (payload: {
    csvText: string;
    defaultNiche: NicheId;
    defaultCity: string;
    campaignGroup: string;
  }) => Promise<void>;
}) {
  const { language, t } = usePreferences();
  const [csvText, setCsvText] = useState(
    "nome,telefone,site,nicho,bairro,cidade,instagram\nClínica Exemplo,(83) 99999-0001,,estetica,Manaíra,João Pessoa,@clinicaexemplo",
  );
  const [defaultNiche, setDefaultNiche] = useState<NicheId>("estetica");
  const [defaultCity, setDefaultCity] = useState("João Pessoa");
  const [campaignGroup, setCampaignGroup] = useState("Importação CSV");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await onImport({ csvText, defaultNiche, defaultCity, campaignGroup });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogShell title={t("csvTitle")} description={t("csvDesc")} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldDefaultNiche")}
            <select
              value={defaultNiche}
              onChange={(e) => setDefaultNiche(e.target.value as NicheId)}
              className="control-select mt-1 w-full"
            >
              {SERVICE_NICHES.map((item) => (
                <option key={item.id} value={item.id}>
                  {language === "pt" ? item.labelPt : item.labelEn}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldDefaultCity")}
            <input
              type="text"
              value={defaultCity}
              onChange={(e) => setDefaultCity(e.target.value)}
              className="control-input mt-1"
            />
          </label>
          <label className="block text-[11.5px] font-medium text-[var(--muted)]">
            {t("fieldGroup")}
            <input
              type="text"
              value={campaignGroup}
              onChange={(e) => setCampaignGroup(e.target.value)}
              className="control-input mt-1"
            />
          </label>
        </div>

        <label className="block text-[11.5px] font-medium text-[var(--muted)]">
          {t("fieldCsvRows")}
          <textarea
            rows={7}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="control-input mt-1 font-mono text-xs"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t("close")}
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            <Upload size={14} aria-hidden="true" />
            {saving ? "..." : t("csvImportRun")}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

const TAG_SWATCHES = [
  "#c2410c",
  "#dc2626",
  "#d97706",
  "#15803d",
  "#0f766e",
  "#2563eb",
  "#7c3aed",
  "#be123c",
];

export function TagsManagerModal({
  tags,
  onClose,
  onCreateTag,
  onDeleteTag,
}: {
  tags: LeadTag[];
  onClose: () => void;
  onCreateTag: (name: string, color: string) => Promise<void>;
  onDeleteTag: (tagId: string) => Promise<void>;
}) {
  const { t } = usePreferences();
  const [name, setName] = useState("");
  const [color, setColor] = useState(TAG_SWATCHES[0]!);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreateTag(name, color);
      setName("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogShell title={t("tagsTitle")} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("fieldTagPlaceholder")}
            className="control-input flex-1"
            aria-label={t("createTag")}
          />
          <button type="submit" disabled={saving} className="btn-primary">
            <Plus size={14} aria-hidden="true" />
            {t("createTag")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TAG_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={`Color ${swatch}`}
              aria-pressed={color === swatch}
              className={`h-7 w-7 rounded-full border-2 transition ${
                color === swatch ? "scale-110 border-[var(--ink)]" : "border-transparent"
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      </form>

      <ul className="mt-4 max-h-64 space-y-1.5 overflow-y-auto">
        {tags.map((tag) => (
          <li
            key={tag.id}
            className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: tag.color }}
                aria-hidden="true"
              />
              {tag.name}
            </span>
            <button
              type="button"
              onClick={() => void onDeleteTag(tag.id)}
              aria-label={`Delete ${tag.name}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] transition hover:bg-red-500/10 hover:text-red-600"
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </DialogShell>
  );
}
