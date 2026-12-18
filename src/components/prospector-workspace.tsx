"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Clock,
  EyeOff,
  LayoutGrid,
  List,
  Menu,
  PanelLeft,
  Plus,
  Radar,
  Search,
  SlidersHorizontal,
  Tag as TagIcon,
  Upload,
  X,
} from "lucide-react";
import { EmptyStateCard, VisitorBanner } from "@daviandrade/ui";
import { toast } from "sonner";
import { LeadDetailModal } from "@/components/lead-detail-modal";
import { usePreferences } from "@/components/preferences";
import {
  CsvImportModal,
  NewLeadModal,
  ScannerModal,
  TagsManagerModal,
} from "@/components/workspace-modals";
import { parseCsvLeads } from "@/lib/csv-import";
import { normalizeBrazilianPhone } from "@/lib/message-templates";
import { getNicheById, SERVICE_NICHES } from "@/lib/niches";
import { classifyInitialSiteStatus, computeLeadScore } from "@/lib/places-scanner";
import {
  DEFAULT_DAILY_CONTACT_GOAL,
  PIPELINE_STAGES,
  SITE_STATUSES,
  type AgencyMonthlyStatus,
  type Lead,
  type LeadTag,
  type NicheId,
  type PipelineStage,
  type SiteAuditResult,
  type SiteStatus,
  type WorkspacePayload,
} from "@/lib/types";

const THREE_DAYS_MS = 3 * 86_400_000;

function isFollowupOverdue(lead: Lead, nowMs: number): boolean {
  if (lead.stage !== "contacted" || !lead.lastContactedAt) return false;
  return nowMs - new Date(lead.lastContactedAt).getTime() >= THREE_DAYS_MS;
}

function siteStatusDotColor(status: SiteStatus): string {
  switch (status) {
    case "no_site":
      return "#dc2626";
    case "social_only":
      return "#d97706";
    case "agency_monthly":
      return "#7c3aed";
    case "site_outdated":
      return "#ea580c";
    default:
      return "#15803d";
  }
}

function stageDotColor(stage: PipelineStage): string {
  switch (stage) {
    case "new":
      return "#71717a";
    case "ready":
      return "#c2410c";
    case "contacted":
      return "#2563eb";
    case "replied":
      return "#0d9488";
    case "preview_sent":
      return "#7c3aed";
    case "won":
      return "#15803d";
    case "no_reply":
      return "#a1a1aa";
    case "lost":
      return "#dc2626";
  }
}

export function ProspectorWorkspace({ initialData }: { initialData: WorkspacePayload }) {
  const { language, t } = usePreferences();
  const [leads, setLeads] = useState<Lead[]>(initialData.leads);
  const [tags, setTags] = useState<LeadTag[]>(initialData.tags);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [search, setSearch] = useState("");
  const [siteFilter, setSiteFilter] = useState<SiteStatus | "all">("all");
  const [nicheFilter, setNicheFilter] = useState<NicheId | "all">("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>("all");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [followupOnly, setFollowupOnly] = useState(false);
  const [hideEmptyColumns, setHideEmptyColumns] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileStageFilter, setMobileStageFilter] = useState<PipelineStage | "all">("all");

  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);

  const boardScrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollCue, setScrollCue] = useState({ left: false, right: false });

  const isCloud = initialData.mode === "cloud";
  const [referenceNow] = useState(() => Date.now());

  const tagById = useMemo(() => new Map(tags.map((item) => [item.id, item])), [tags]);

  const campaignGroups = useMemo(
    () =>
      Array.from(new Set(leads.map((l) => l.campaignGroup.trim()).filter(Boolean))).sort(),
    [leads],
  );

  const neighborhoods = useMemo(
    () =>
      Array.from(new Set(leads.map((l) => l.neighborhood.trim()).filter(Boolean))).sort(),
    [leads],
  );

  const filteredLeads = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (siteFilter !== "all" && lead.siteStatus !== siteFilter) return false;
      if (nicheFilter !== "all" && lead.niche !== nicheFilter) return false;
      if (groupFilter !== "all" && lead.campaignGroup !== groupFilter) return false;
      if (neighborhoodFilter !== "all" && lead.neighborhood !== neighborhoodFilter) return false;
      if (followupOnly && !isFollowupOverdue(lead, referenceNow)) return false;
      if (
        selectedTagIds.length > 0 &&
        !selectedTagIds.every((tagId) => lead.tagIds.includes(tagId))
      ) {
        return false;
      }
      if (query) {
        const hay = [
          lead.name,
          lead.phone,
          lead.websiteUrl,
          lead.instagramHandle,
          lead.neighborhood,
          lead.city,
          lead.agencyName,
          lead.campaignGroup,
          lead.notes,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [
    leads,
    search,
    siteFilter,
    nicheFilter,
    groupFilter,
    neighborhoodFilter,
    followupOnly,
    selectedTagIds,
    referenceNow,
  ]);

  const metrics = useMemo(() => {
    const todayStr = new Date(referenceNow).toISOString().slice(0, 10);
    const contactedToday = leads.filter(
      (l) => l.lastContactedAt && l.lastContactedAt.slice(0, 10) === todayStr,
    ).length;
    const totalContacted = leads.filter((l) =>
      ["contacted", "replied", "preview_sent", "won", "no_reply", "lost"].includes(l.stage),
    ).length;
    const totalReplied = leads.filter((l) =>
      ["replied", "preview_sent", "won", "lost"].includes(l.stage),
    ).length;
    const responseRate =
      totalContacted > 0 ? Math.round((totalReplied / totalContacted) * 100) : 0;
    const previewsSent = leads.filter((l) => l.stage === "preview_sent").length;
    const wonLeads = leads.filter((l) => l.stage === "won");
    const wonRevenue = wonLeads.reduce((sum, l) => sum + l.estimatedValueBrl, 0);
    const followupsDue = leads.filter((l) => isFollowupOverdue(l, referenceNow)).length;
    return {
      contactedToday,
      responseRate,
      previewsSent,
      wonCount: wonLeads.length,
      wonRevenue,
      followupsDue,
    };
  }, [leads, referenceNow]);

  const activeDropdownCount =
    (siteFilter !== "all" ? 1 : 0) +
    (nicheFilter !== "all" ? 1 : 0) +
    (groupFilter !== "all" ? 1 : 0) +
    (neighborhoodFilter !== "all" ? 1 : 0);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    activeDropdownCount > 0 ||
    selectedTagIds.length > 0 ||
    followupOnly;

  const activeLead = useMemo(
    () => leads.find((item) => item.id === activeLeadId) ?? null,
    [leads, activeLeadId],
  );

  const visibleStages = useMemo(() => {
    return PIPELINE_STAGES.filter((stage) => {
      if (mobileStageFilter !== "all" && stage !== mobileStageFilter) return false;
      if (hideEmptyColumns) {
        return filteredLeads.some((lead) => lead.stage === stage);
      }
      return true;
    });
  }, [filteredLeads, hideEmptyColumns, mobileStageFilter]);

  const updateScrollCue = useCallback(() => {
    const el = boardScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 8;
    const lastChild = el.lastElementChild;
    const containerRect = el.getBoundingClientRect();
    const lastColVisible =
      lastChild !== null &&
      containerRect.width > 0 &&
      lastChild.getBoundingClientRect().right <= containerRect.right + 4;
    const right = maxScroll > 8 && el.scrollLeft < maxScroll - 8 && !lastColVisible;
    setScrollCue((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    if (viewMode !== "board" || mobileStageFilter !== "all") return;
    const el = boardScrollRef.current;
    if (!el) return;

    const raf = window.requestAnimationFrame(updateScrollCue);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScrollCue) : null;
    observer?.observe(el);
    el.addEventListener("scrollend", updateScrollCue);

    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      el.removeEventListener("scrollend", updateScrollCue);
    };
  }, [
    viewMode,
    mobileStageFilter,
    sidebarCollapsed,
    visibleStages.length,
    filteredLeads.length,
    updateScrollCue,
  ]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSidebarOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  function clearAllFilters() {
    setSearch("");
    setSiteFilter("all");
    setNicheFilter("all");
    setGroupFilter("all");
    setNeighborhoodFilter("all");
    setSelectedTagIds([]);
    setFollowupOnly(false);
    setMobileStageFilter("all");
  }

  function toggleTagFilter(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  async function handleUpdateLead(
    leadId: string,
    patch: Partial<{
      name: string;
      niche: NicheId;
      city: string;
      neighborhood: string;
      phone: string;
      websiteUrl: string;
      instagramHandle: string;
      facebookUrl: string;
      siteStatus: SiteStatus;
      agencyName: string;
      agencyUrl: string;
      agencyChargesMonthly: AgencyMonthlyStatus;
      agencyFeeEvidence: string;
      stage: PipelineStage;
      campaignGroup: string;
      estimatedValueBrl: number;
      lostReason: string;
      notes: string;
      tagIds: string[];
      markContacted: boolean;
    }>,
  ) {
    if (!isCloud) {
      const nowIso = new Date().toISOString();
      setLeads((prev) =>
        prev.map((item) => {
          if (item.id !== leadId) return item;
          const nextSiteStatus = patch.siteStatus ?? item.siteStatus;
          const nextWhatsapp =
            typeof patch.phone === "string"
              ? normalizeBrazilianPhone(patch.phone)
              : item.whatsappDigits;
          const nextStage = patch.markContacted
            ? item.stage === "new" || item.stage === "ready"
              ? "contacted"
              : (patch.stage ?? item.stage)
            : (patch.stage ?? item.stage);
          return {
            ...item,
            ...patch,
            whatsappDigits: nextWhatsapp,
            stage: nextStage,
            score: computeLeadScore({
              siteStatus: nextSiteStatus,
              googleRating: item.googleRating,
              googleReviewCount: item.googleReviewCount,
              whatsappDigits: nextWhatsapp,
            }),
            lastContactedAt: patch.markContacted ? nowIso : item.lastContactedAt,
            updatedAt: nowIso,
            activities: patch.markContacted
              ? [
                {
                  id: `demo-act-${Date.now()}`,
                  leadId,
                  kind: "contacted",
                  summary: t("demoContactedActivity"),
                  createdAt: nowIso,
                },
                ...item.activities,
              ]
              : item.activities,
          };
        }),
      );
      toast.success(t("toastDemoUpdated"));
      return;
    }

    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      toast.error(t("toastSaveError"));
      return;
    }
    const data = (await res.json()) as { lead: Lead };
    setLeads((prev) => prev.map((item) => (item.id === leadId ? data.lead : item)));
    toast.success(t("toastSaved"));
  }

  async function handleAuditLead(leadId: string, websiteUrl: string) {
    const res = await fetch(`/api/leads/${leadId}/audit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ websiteUrl }),
    });
    if (!res.ok) {
      toast.error(t("toastAuditError"));
      return;
    }
    const data = (await res.json()) as { audit: SiteAuditResult; lead: Lead | null };
    if (data.lead) {
      setLeads((prev) => prev.map((item) => (item.id === leadId ? data.lead! : item)));
    } else {
      const nowIso = new Date().toISOString();
      const suggestedIds = data.audit.suggestedTagNames
        .map((name) => tags.find((tg) => tg.name === name)?.id)
        .filter((id): id is string => Boolean(id));
      setLeads((prev) =>
        prev.map((item) =>
          item.id !== leadId
            ? item
            : {
              ...item,
              websiteUrl,
              siteStatus: data.audit.siteStatus,
              sitePlatform: data.audit.sitePlatform,
              siteHasHttps: data.audit.siteHasHttps,
              siteHasViewport: data.audit.siteHasViewport,
              siteCopyrightYear: data.audit.siteCopyrightYear,
              siteResponseMs: data.audit.siteResponseMs,
              instagramHandle: item.instagramHandle || data.audit.instagramHandle,
              facebookUrl: item.facebookUrl || data.audit.facebookUrl,
              whatsappDigits: item.whatsappDigits || data.audit.whatsappDigits,
              agencyName: data.audit.agencyName || item.agencyName,
              agencyUrl: data.audit.agencyUrl || item.agencyUrl,
              agencyChargesMonthly: data.audit.agencyChargesMonthly,
              agencyFeeEvidence: data.audit.agencyFeeEvidence,
              tagIds: Array.from(new Set([...item.tagIds, ...suggestedIds])),
              lastAuditedAt: nowIso,
              updatedAt: nowIso,
            },
        ),
      );
    }
    toast.success(t("toastAuditDone"));
  }

  async function handleDeleteLead(leadId: string) {
    if (!isCloud) {
      setLeads((prev) => prev.filter((item) => item.id !== leadId));
      setActiveLeadId(null);
      toast.success(t("toastDemoDeleted"));
      return;
    }
    const res = await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(t("toastDeleteError"));
      return;
    }
    setLeads((prev) => prev.filter((item) => item.id !== leadId));
    setActiveLeadId(null);
    toast.success(t("toastDeleted"));
  }

  async function handleCreateLead(payload: {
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
  }) {
    if (!isCloud) {
      const nowIso = new Date().toISOString();
      const nicheDef = getNicheById(payload.niche);
      const whatsappDigits = normalizeBrazilianPhone(payload.phone);
      const siteStatus = classifyInitialSiteStatus(payload.websiteUrl);
      const newItem: Lead = {
        id: `demo-${Date.now()}`,
        googlePlaceId: null,
        name: payload.name,
        niche: payload.niche,
        city: payload.city,
        neighborhood: payload.neighborhood,
        address: [payload.neighborhood, payload.city].filter(Boolean).join(" · "),
        phone: payload.phone,
        whatsappDigits,
        websiteUrl: payload.websiteUrl,
        googleMapsUrl: "",
        instagramHandle: payload.instagramHandle,
        facebookUrl: "",
        googleRating: null,
        googleReviewCount: null,
        siteStatus,
        sitePlatform: "",
        siteHasHttps: null,
        siteHasViewport: null,
        siteCopyrightYear: null,
        siteResponseMs: null,
        agencyName: "",
        agencyUrl: "",
        agencyChargesMonthly: "unknown",
        agencyFeeEvidence: "",
        stage: "ready",
        campaignGroup: payload.campaignGroup,
        score: computeLeadScore({
          siteStatus,
          googleRating: null,
          googleReviewCount: null,
          whatsappDigits,
        }),
        estimatedValueBrl: nicheDef.defaultPackageBrl,
        lostReason: "",
        notes: payload.notes,
        tagIds:
          siteStatus === "no_site"
            ? ["tag-sem-site"]
            : siteStatus === "social_only"
              ? ["tag-so-redes"]
              : [],
        lastContactedAt: null,
        lastAuditedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        activities: [],
      };
      setLeads((prev) => [newItem, ...prev]);
      toast.success(t("toastDemoCreated"));
      return;
    }

    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "single", ...payload }),
    });
    const data = (await res.json()) as { lead?: Lead | null; duplicates?: number; error?: string };
    if (!res.ok) {
      toast.error(data.error || t("toastCreateError"));
      return;
    }
    if (data.lead) {
      setLeads((prev) => [data.lead!, ...prev]);
      toast.success(t("toastCreated"));
    } else if (data.duplicates) {
      toast.info(t("toastDuplicateIgnored"));
    }
  }

  async function handleCsvImport(payload: {
    csvText: string;
    defaultNiche: NicheId;
    defaultCity: string;
    campaignGroup: string;
  }) {
    if (!isCloud) {
      const parsed = parseCsvLeads(payload.csvText, {
        niche: payload.defaultNiche,
        city: payload.defaultCity,
      });
      const nowIso = new Date().toISOString();
      const added: Lead[] = parsed.leads.map((item, idx) => ({
        id: `demo-csv-${Date.now()}-${idx}`,
        googlePlaceId: null,
        name: item.name,
        niche: item.niche,
        city: item.city,
        neighborhood: item.neighborhood,
        address: item.address,
        phone: item.phone,
        whatsappDigits: item.whatsappDigits,
        websiteUrl: item.websiteUrl,
        googleMapsUrl: "",
        instagramHandle: item.instagramHandle,
        facebookUrl: item.facebookUrl,
        googleRating: null,
        googleReviewCount: null,
        siteStatus: item.siteStatus,
        sitePlatform: "",
        siteHasHttps: null,
        siteHasViewport: null,
        siteCopyrightYear: null,
        siteResponseMs: null,
        agencyName: "",
        agencyUrl: "",
        agencyChargesMonthly: "unknown",
        agencyFeeEvidence: "",
        stage: "new",
        campaignGroup: payload.campaignGroup,
        score: item.score,
        estimatedValueBrl: item.estimatedValueBrl,
        lostReason: "",
        notes: item.notes,
        tagIds:
          item.siteStatus === "no_site"
            ? ["tag-sem-site"]
            : item.siteStatus === "social_only"
              ? ["tag-so-redes"]
              : [],
        lastContactedAt: null,
        lastAuditedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        activities: [],
      }));
      setLeads((prev) => [...added, ...prev]);
      toast.success(`+${added.length} (${parsed.skippedExcluded} skip)`);
      return;
    }

    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "csv", ...payload }),
    });
    const data = (await res.json()) as {
      created?: Lead[];
      duplicates?: number;
      excluded?: number;
      error?: string;
    };
    if (!res.ok) {
      toast.error(data.error || t("toastCsvError"));
      return;
    }
    const created = data.created ?? [];
    if (created.length > 0) {
      setLeads((prev) => [...created, ...prev]);
    }
    toast.success(`+${created.length} · ${data.duplicates ?? 0} dup · ${data.excluded ?? 0} skip`);
  }

  async function handleRunScan(payload: {
    niche: NicheId;
    city: string;
    neighborhood: string;
    customQuery: string;
    queryIndex?: number;
    pageToken?: string;
    campaignGroup: string;
    auditWebsites: boolean;
  }): Promise<{
    createdCount: number;
    duplicates: number;
    nextPageToken: string | null;
    textQuery: string;
  } | null> {
    if (!isCloud) {
      toast.info(t("loginRequiredToast"));
      return null;
    }
    const res = await fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      created?: Lead[];
      duplicates?: number;
      scannedCount?: number;
      nextPageToken?: string | null;
      textQuery?: string;
      error?: string;
    };
    if (!res.ok) {
      toast.error(data.error || t("toastScanError"));
      return null;
    }
    const created = data.created ?? [];
    if (created.length > 0) {
      setLeads((prev) => [...created, ...prev]);
    }
    return {
      createdCount: created.length,
      duplicates: data.duplicates ?? 0,
      nextPageToken: data.nextPageToken ?? null,
      textQuery: data.textQuery ?? "",
    };
  }

  async function handleCreateTag(name: string, color: string) {
    if (!isCloud) {
      const clean = name.trim().toLowerCase().replace(/\s+/g, "-");
      setTags((prev) => [...prev, { id: `demo-tag-${Date.now()}`, name: clean, color }]);
      toast.success(t("toastTagDemoCreated"));
      return;
    }
    const res = await fetch("/api/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color }),
    });
    if (!res.ok) {
      toast.error(t("toastTagError"));
      return;
    }
    const data = (await res.json()) as { tag: LeadTag };
    setTags((prev) => {
      const exists = prev.some((item) => item.id === data.tag.id);
      return exists ? prev.map((item) => (item.id === data.tag.id ? data.tag : item)) : [...prev, data.tag];
    });
    toast.success(t("toastTagSaved"));
  }

  async function handleDeleteTag(tagId: string) {
    if (!isCloud) {
      setTags((prev) => prev.filter((item) => item.id !== tagId));
      setSelectedTagIds((prev) => prev.filter((id) => id !== tagId));
      return;
    }
    const res = await fetch(`/api/tags?id=${encodeURIComponent(tagId)}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(t("toastTagDeleteError"));
      return;
    }
    setTags((prev) => prev.filter((item) => item.id !== tagId));
    setSelectedTagIds((prev) => prev.filter((id) => id !== tagId));
    setLeads((prev) =>
      prev.map((lead) => ({ ...lead, tagIds: lead.tagIds.filter((id) => id !== tagId) })),
    );
  }

  const dailyGoalPct = Math.min(
    100,
    Math.round((metrics.contactedToday / DEFAULT_DAILY_CONTACT_GOAL) * 100),
  );

  function renderSidebarContent(closeOnAction: boolean) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-[1.15rem] font-bold tracking-[-0.02em] text-[var(--ink)]">
            {t("workspaceTitle")}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-[var(--muted)] tabular-nums">
            {filteredLeads.length}
            {filteredLeads.length !== leads.length ? ` / ${leads.length}` : ""}{" "}
            {t("clientsCountSuffix")}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {t("sidebarActions")}
          </p>
          <button
            type="button"
            onClick={() => {
              if (closeOnAction) setSidebarOpen(false);
              setScannerOpen(true);
            }}
            className="btn-primary w-full justify-start"
          >
            <Radar size={14} aria-hidden="true" />
            <span>{t("scanGoogle")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (closeOnAction) setSidebarOpen(false);
              setNewLeadOpen(true);
            }}
            className="btn-secondary w-full justify-start"
          >
            <Plus size={14} aria-hidden="true" />
            <span>{t("newLead")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (closeOnAction) setSidebarOpen(false);
              setCsvOpen(true);
            }}
            className="btn-secondary w-full justify-start"
          >
            <Upload size={14} aria-hidden="true" />
            <span>{t("importCsv")}</span>
          </button>
        </div>

        <section aria-label="Sales metrics" className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {t("sidebarMetrics")}
          </p>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <div className="px-3.5 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[var(--muted)]">{t("kpiContactedToday")}</span>
                <span className="font-mono text-sm font-bold tabular-nums">
                  {metrics.contactedToday}
                  <span className="text-[11px] font-normal text-[var(--muted)]">
                    /{DEFAULT_DAILY_CONTACT_GOAL}
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-accent)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${dailyGoalPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="text-xs text-[var(--muted)]">{t("kpiResponseRate")}</span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {metrics.responseRate}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="text-xs text-[var(--muted)]">{t("kpiPreviews")}</span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {metrics.previewsSent}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div>
                <p className="text-xs text-[var(--muted)]">{t("kpiWonRevenue")}</p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums">
                  {metrics.wonCount}{" "}
                  {metrics.wonCount === 1 ? t("closedCountSingular") : t("closedCountPlural")}
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                R$ {metrics.wonRevenue.toLocaleString("pt-BR")}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setFollowupOnly((prev) => !prev);
                if (closeOnAction) setSidebarOpen(false);
              }}
              aria-pressed={followupOnly}
              className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${followupOnly
                ? "bg-[var(--accent-soft)]"
                : "hover:bg-[var(--surface-subtle)]"
                }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <Clock size={12} className="text-[var(--accent)]" aria-hidden="true" />
                {t("kpiFollowups")}
              </span>
              <span className="font-mono text-sm font-bold text-[var(--accent-ink)] tabular-nums">
                {metrics.followupsDue}
              </span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!isCloud && !bannerDismissed ? (
        <VisitorBanner
          language={language}
          message={t("visitorBanner")}
          onDismiss={() => setBannerDismissed(true)}
          dismissLabel={t("dismissBanner")}
        />
      ) : null}

      <div className="flex min-h-0 w-full flex-1 px-[var(--page-padding-x)] pb-2 pt-3">
        <aside
          aria-label="Workspace sidebar"
          aria-hidden={sidebarCollapsed}
          inert={sidebarCollapsed || undefined}
          data-collapsed={sidebarCollapsed ? "true" : "false"}
          className="sidebar-shell hidden shrink-0 lg:flex lg:min-h-0 lg:flex-col"
        >
          <div className="min-h-0 w-[248px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            {renderSidebarContent(false)}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <section aria-label="Filters" className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                aria-expanded={!sidebarCollapsed}
                aria-label={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
                title={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
                className="btn-secondary hidden w-9 shrink-0 px-0 lg:inline-flex"
              >
                <Menu size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label={t("openSidebar")}
                className="btn-secondary lg:hidden"
              >
                <PanelLeft size={15} aria-hidden="true" />
                <span>{t("sidebarMetrics")}</span>
                {metrics.followupsDue > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-[var(--accent-fg)] tabular-nums">
                    {metrics.followupsDue}
                  </span>
                ) : null}
              </button>

              <div className="relative min-w-[180px] flex-1 sm:max-w-md">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  aria-hidden="true"
                />
                <input
                  id="prospector-search"
                  name="search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchPlaceholder")}
                  className="control-input pl-8.5"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                className={`btn-secondary ${filtersOpen || activeDropdownCount > 0
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                  : ""
                  }`}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>{t("filtersLabel")}</span>
                {activeDropdownCount > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-[var(--accent-fg)] tabular-nums">
                    {activeDropdownCount}
                  </span>
                ) : null}
              </button>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-[var(--accent-ink)] hover:underline"
                >
                  {t("clearFilters")}
                </button>
              ) : null}

              <div className="ml-auto flex items-center gap-2">
                {viewMode === "board" ? (
                  <button
                    type="button"
                    onClick={() => setHideEmptyColumns((prev) => !prev)}
                    aria-pressed={hideEmptyColumns}
                    className={`hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition md:inline-flex ${hideEmptyColumns
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                  >
                    <EyeOff size={13} aria-hidden="true" />
                    <span>{t("hideEmpty")}</span>
                  </button>
                ) : null}

                <div
                  className="inline-flex h-9 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
                  role="group"
                  aria-label="View mode"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("board")}
                    aria-pressed={viewMode === "board"}
                    className={`inline-flex h-full items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${viewMode === "board"
                      ? "bg-[var(--bg-accent)] text-[var(--ink)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                  >
                    <LayoutGrid size={13} aria-hidden="true" />
                    {t("viewBoard")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                    className={`inline-flex h-full items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${viewMode === "list"
                      ? "bg-[var(--bg-accent)] text-[var(--ink)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                  >
                    <List size={13} aria-hidden="true" />
                    {t("viewList")}
                  </button>
                </div>
              </div>
            </div>

            {filtersOpen ? (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="block text-[11px] font-semibold text-[var(--muted)]">
                  {t("filterSiteLabel")}
                  <select
                    id="filter-site"
                    name="siteStatus"
                    aria-label={t("allSiteStatuses")}
                    value={siteFilter}
                    onChange={(e) => setSiteFilter(e.target.value as SiteStatus | "all")}
                    className="control-select mt-1.5 w-full"
                  >
                    <option value="all">{t("allSiteStatuses")}</option>
                    {SITE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(`site_${st}`)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[11px] font-semibold text-[var(--muted)]">
                  {t("filterNicheLabel")}
                  <select
                    id="filter-niche"
                    name="niche"
                    aria-label={t("allNiches")}
                    value={nicheFilter}
                    onChange={(e) => setNicheFilter(e.target.value as NicheId | "all")}
                    className="control-select mt-1.5 w-full"
                  >
                    <option value="all">{t("allNiches")}</option>
                    {SERVICE_NICHES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {language === "pt" ? item.labelPt : item.labelEn}
                      </option>
                    ))}
                  </select>
                </label>

                {neighborhoods.length > 0 ? (
                  <label className="block text-[11px] font-semibold text-[var(--muted)]">
                    {t("filterNeighborhoodLabel")}
                    <select
                      id="filter-neighborhood"
                      name="neighborhood"
                      aria-label={t("allNeighborhoods")}
                      value={neighborhoodFilter}
                      onChange={(e) => setNeighborhoodFilter(e.target.value)}
                      className="control-select mt-1.5 w-full"
                    >
                      <option value="all">{t("allNeighborhoods")}</option>
                      {neighborhoods.map((nb) => (
                        <option key={nb} value={nb}>
                          {nb}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {campaignGroups.length > 0 ? (
                  <label className="block text-[11px] font-semibold text-[var(--muted)]">
                    {t("filterGroupLabel")}
                    <select
                      id="filter-group"
                      name="campaignGroup"
                      aria-label={t("allGroups")}
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                      className="control-select mt-1.5 w-full"
                    >
                      <option value="all">{t("allGroups")}</option>
                      {campaignGroups.map((grp) => (
                        <option key={grp} value={grp}>
                          {grp}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
                <span className="inline-flex shrink-0 items-center gap-1 pr-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  <TagIcon size={11} aria-hidden="true" />
                  {t("tagsSectionLabel")}
                </span>
                {tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTagFilter(tag.id)}
                      aria-pressed={active}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${active
                        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)]"
                        }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: tag.color }}
                        aria-hidden="true"
                      />
                      {tag.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setTagsOpen(true)}
                  aria-label={t("manageTags")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)] transition hover:border-[var(--ink)] hover:text-[var(--ink)]"
                >
                  <Plus size={11} aria-hidden="true" />
                  <span>{t("addTagInline")}</span>
                </button>
              </div>
            </div>
          </section>

          {viewMode === "board" && filteredLeads.length > 0 ? (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 md:hidden">
              <button
                type="button"
                onClick={() => setMobileStageFilter("all")}
                aria-pressed={mobileStageFilter === "all"}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${mobileStageFilter === "all"
                  ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
                  }`}
              >
                {t("allStages")} ({filteredLeads.length})
              </button>
              {PIPELINE_STAGES.map((stage) => {
                const count = filteredLeads.filter((l) => l.stage === stage).length;
                if (count === 0) return null;
                const active = mobileStageFilter === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setMobileStageFilter(stage)}
                    aria-pressed={active}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${active
                      ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
                      }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: stageDotColor(stage) }}
                      aria-hidden="true"
                    />
                    {t(`stage_${stage}`)} ({count})
                  </button>
                );
              })}
            </div>
          ) : null}

          {filteredLeads.length === 0 ? (
            <EmptyStateCard
              icon={<Radar size={22} aria-hidden="true" />}
              title={t("noLeadsMatch")}
              description={t("noLeadsHint")}
              primaryAction={
                hasActiveFilters ? (
                  <button type="button" onClick={clearAllFilters} className="btn-secondary">
                    {t("clearFilters")}
                  </button>
                ) : (
                  <button type="button" onClick={() => setNewLeadOpen(true)} className="btn-primary">
                    <Plus size={14} aria-hidden="true" />
                    {t("newLead")}
                  </button>
                )
              }
            />
          ) : viewMode === "board" ? (
            <section aria-label="Pipeline Board" className="board-viewport">
              {mobileStageFilter === "all" && scrollCue.left ? (
                <div className="board-edge-fade-left" aria-hidden="true" />
              ) : null}

              {mobileStageFilter === "all" && scrollCue.right ? (
                <div className="board-edge-fade-right" aria-hidden="true" />
              ) : null}

              <div
                ref={boardScrollRef}
                onScroll={updateScrollCue}
                className={
                  mobileStageFilter !== "all"
                    ? "grid flex-1 grid-cols-1 gap-3"
                    : "board-columns-scroll"
                }
              >
                {visibleStages.map((stage) => {
                  const stageLeads = filteredLeads.filter((lead) => lead.stage === stage);
                  const stageValue = stageLeads.reduce((sum, l) => sum + l.estimatedValueBrl, 0);
                  return (
                    <div
                      key={stage}
                      className="flex min-h-0 flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-accent)]/55 p-2.5 lg:h-full"
                    >
                      <div className="mb-2 flex shrink-0 items-center justify-between gap-2 px-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: stageDotColor(stage) }}
                            aria-hidden="true"
                          />
                          <h2 className="truncate text-xs font-semibold text-[var(--ink)]">
                            {t(`stage_${stage}`)}
                          </h2>
                          <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                            {stageLeads.length}
                          </span>
                        </div>
                        {stageValue > 0 ? (
                          <span className="shrink-0 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                            R$ {stageValue.toLocaleString("pt-BR")}
                          </span>
                        ) : null}
                      </div>

                      {stageLeads.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-5 text-center text-[11.5px] text-[var(--muted)]">
                          {t("emptyStageHint")}
                        </p>
                      ) : (
                        <div className="board-column-cards min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
                          {stageLeads.map((lead) => {
                            const nicheDef = getNicheById(lead.niche);
                            const overdue = isFollowupOverdue(lead, referenceNow);
                            return (
                              <button
                                key={lead.id}
                                type="button"
                                onClick={() => setActiveLeadId(lead.id)}
                                className="group w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--border-strong)] active:scale-[0.99]"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[13px] font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--accent-ink)]">
                                    {lead.name}
                                  </span>
                                  <span
                                    className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${lead.score >= 80
                                      ? "text-[var(--accent-ink)]"
                                      : "text-[var(--muted)]"
                                      }`}
                                  >
                                    {lead.score}
                                  </span>
                                </div>

                                <p className="mt-1 text-[11.5px] text-[var(--muted)]">
                                  {language === "pt" ? nicheDef.labelPt : nicheDef.labelEn}
                                  {lead.neighborhood ? ` · ${lead.neighborhood}` : ""}
                                  {lead.googleRating !== null
                                    ? ` · ★ ${lead.googleRating.toFixed(1)}`
                                    : ""}
                                </p>

                                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: siteStatusDotColor(lead.siteStatus) }}
                                      aria-hidden="true"
                                    />
                                    {t(`site_${lead.siteStatus}`)}
                                  </span>

                                  {overdue ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)]">
                                      <AlertCircle size={11} aria-hidden="true" />
                                      {t("followupDueBadge")}
                                    </span>
                                  ) : null}
                                </div>

                                {lead.agencyName ? (
                                  <p className="mt-1 truncate text-[11px] text-[var(--muted)]">
                                    {lead.agencyName}
                                    {lead.agencyChargesMonthly === "yes"
                                      ? ` · ${t("monthlyBadge")}`
                                      : ""}
                                  </p>
                                ) : null}

                                {lead.tagIds.length > 0 ? (
                                  <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[var(--border)]/70 pt-2">
                                    {lead.tagIds.slice(0, 3).map((tagId) => {
                                      const tag = tagById.get(tagId);
                                      if (!tag) return null;
                                      return (
                                        <span
                                          key={tag.id}
                                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink)]"
                                          style={{
                                            backgroundColor: `color-mix(in srgb, ${tag.color} 13%, transparent)`,
                                          }}
                                        >
                                          <span
                                            className="h-1.5 w-1.5 rounded-full"
                                            style={{ backgroundColor: tag.color }}
                                            aria-hidden="true"
                                          />
                                          {tag.name}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Leads List"
              className="leads-table-region"
            >
              <table className="leads-table">
                <thead>
                  <tr>
                    <th>{t("colClient")}</th>
                    <th>{t("colSiteStatus")}</th>
                    <th>{t("colAgencyStack")}</th>
                    <th>{t("colStage")}</th>
                    <th className="text-right">{t("colScore")}</th>
                    <th className="text-right">{t("colValue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => {
                    const nicheDef = getNicheById(lead.niche);
                    return (
                      <tr
                        key={lead.id}
                        className="cursor-pointer"
                        onClick={() => setActiveLeadId(lead.id)}
                      >
                        <td data-cell="lead">
                          <button
                            type="button"
                            onClick={() => setActiveLeadId(lead.id)}
                            className="text-left text-[13px] font-semibold text-[var(--ink)] hover:text-[var(--accent-ink)]"
                          >
                            {lead.name}
                          </button>
                          <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">
                            {language === "pt" ? nicheDef.labelPt : nicheDef.labelEn}
                            {lead.neighborhood ? ` · ${lead.neighborhood}` : ""}
                            {lead.phone ? ` · ${lead.phone}` : ""}
                          </p>
                        </td>
                        <td data-label={t("colSiteStatus")}>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: siteStatusDotColor(lead.siteStatus) }}
                              aria-hidden="true"
                            />
                            {t(`site_${lead.siteStatus}`)}
                          </span>
                        </td>
                        <td data-label={t("colAgencyStack")} className="text-xs text-[var(--muted)]">
                          {lead.agencyName || lead.sitePlatform || "-"}
                        </td>
                        <td data-label={t("colStage")}>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: stageDotColor(lead.stage) }}
                              aria-hidden="true"
                            />
                            {t(`stage_${lead.stage}`)}
                          </span>
                        </td>
                        <td
                          data-label={t("colScore")}
                          className="text-right font-mono text-xs font-semibold text-[var(--accent-ink)] tabular-nums"
                        >
                          {lead.score}
                        </td>
                        <td
                          data-label={t("colValue")}
                          className="text-right font-mono text-xs font-semibold tabular-nums"
                        >
                          R$ {lead.estimatedValueBrl.toLocaleString("pt-BR")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-start lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t("openSidebar")}
        >
          <button
            type="button"
            className="sidebar-drawer-backdrop fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="sidebar-drawer-panel relative z-10 flex h-dvh w-[min(86vw,310px)] flex-col overflow-y-auto overscroll-contain border-r border-[var(--border)] bg-[var(--surface)] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label={t("closeSidebar")}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--bg-accent)]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {renderSidebarContent(true)}
          </div>
        </div>
      ) : null}

      {activeLead ? (
        <LeadDetailModal
          lead={activeLead}
          tags={tags}
          onClose={() => setActiveLeadId(null)}
          onUpdate={handleUpdateLead}
          onAudit={handleAuditLead}
          onDelete={handleDeleteLead}
        />
      ) : null}

      {scannerOpen ? (
        <ScannerModal
          hasGooglePlacesKey={initialData.hasGooglePlacesKey}
          onClose={() => setScannerOpen(false)}
          onRunScan={handleRunScan}
        />
      ) : null}

      {newLeadOpen ? (
        <NewLeadModal onClose={() => setNewLeadOpen(false)} onCreate={handleCreateLead} />
      ) : null}

      {csvOpen ? (
        <CsvImportModal onClose={() => setCsvOpen(false)} onImport={handleCsvImport} />
      ) : null}

      {tagsOpen ? (
        <TagsManagerModal
          tags={tags}
          onClose={() => setTagsOpen(false)}
          onCreateTag={handleCreateTag}
          onDeleteTag={handleDeleteTag}
        />
      ) : null}
    </div>
  );
}
