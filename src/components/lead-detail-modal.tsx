"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { usePreferences } from "@/components/preferences";
import {
  buildLookupUrls,
  buildWhatsAppUrl,
  generateLeadMessage,
  type MessageVariant,
} from "@/lib/message-templates";
import { getNicheById, SERVICE_NICHES } from "@/lib/niches";
import {
  PIPELINE_STAGES,
  SITE_STATUSES,
  type AgencyMonthlyStatus,
  type Lead,
  type LeadTag,
  type NicheId,
  type PipelineStage,
  type SiteStatus,
} from "@/lib/types";

type MobileTab = "whatsapp" | "details" | "history";

export function LeadDetailModal({
  lead,
  tags,
  onClose,
  onUpdate,
  onAudit,
  onDelete,
}: {
  lead: Lead;
  tags: LeadTag[];
  onClose: () => void;
  onUpdate: (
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
  ) => Promise<void>;
  onAudit: (leadId: string, websiteUrl: string) => Promise<void>;
  onDelete: (leadId: string) => Promise<void>;
}) {
  const { language, t } = usePreferences();
  const [mobileTab, setMobileTab] = useState<MobileTab>("whatsapp");
  const [name, setName] = useState(lead.name);
  const [niche, setNiche] = useState<NicheId>(lead.niche);
  const [city, setCity] = useState(lead.city);
  const [neighborhood, setNeighborhood] = useState(lead.neighborhood);
  const [phone, setPhone] = useState(lead.phone);
  const [websiteUrl, setWebsiteUrl] = useState(lead.websiteUrl);
  const [instagramHandle, setInstagramHandle] = useState(lead.instagramHandle);
  const [facebookUrl, setFacebookUrl] = useState(lead.facebookUrl);
  const [siteStatus, setSiteStatus] = useState<SiteStatus>(lead.siteStatus);
  const [agencyName, setAgencyName] = useState(lead.agencyName);
  const [agencyUrl, setAgencyUrl] = useState(lead.agencyUrl);
  const [agencyChargesMonthly, setAgencyChargesMonthly] = useState<AgencyMonthlyStatus>(
    lead.agencyChargesMonthly,
  );
  const [stage, setStage] = useState<PipelineStage>(lead.stage);
  const [campaignGroup, setCampaignGroup] = useState(lead.campaignGroup);
  const [estimatedValueBrl, setEstimatedValueBrl] = useState(lead.estimatedValueBrl);
  const [lostReason, setLostReason] = useState(lead.lostReason);
  const [notes, setNotes] = useState(lead.notes);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(lead.tagIds);
  const [variant, setVariant] = useState<MessageVariant>("initial");
  const [customMessage, setCustomMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const draftLead = useMemo<Lead>(
    () => ({
      ...lead,
      name,
      niche,
      city,
      neighborhood,
      phone,
      websiteUrl,
      instagramHandle,
      facebookUrl,
      siteStatus,
      agencyName,
      agencyUrl,
      agencyChargesMonthly,
      stage,
      campaignGroup,
      estimatedValueBrl,
      lostReason,
      notes,
      tagIds: selectedTagIds,
    }),
    [
      lead,
      name,
      niche,
      city,
      neighborhood,
      phone,
      websiteUrl,
      instagramHandle,
      facebookUrl,
      siteStatus,
      agencyName,
      agencyUrl,
      agencyChargesMonthly,
      stage,
      campaignGroup,
      estimatedValueBrl,
      lostReason,
      notes,
      selectedTagIds,
    ],
  );

  const generatedMessage = useMemo(
    () => generateLeadMessage(draftLead, variant),
    [draftLead, variant],
  );

  const activeMessage = customMessage || generatedMessage;
  const whatsappHref = buildWhatsAppUrl(phone || lead.whatsappDigits, activeMessage);
  const lookups = buildLookupUrls(draftLead);
  const nicheDef = getNicheById(niche);

  function toggleTag(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onUpdate(lead.id, {
        name,
        niche,
        city,
        neighborhood,
        phone,
        websiteUrl,
        instagramHandle,
        facebookUrl,
        siteStatus,
        agencyName,
        agencyUrl,
        agencyChargesMonthly,
        stage,
        campaignGroup,
        estimatedValueBrl,
        lostReason,
        notes,
        tagIds: selectedTagIds,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAuditClick() {
    setAuditing(true);
    try {
      await onAudit(lead.id, websiteUrl);
    } finally {
      setAuditing(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeMessage);
      setCopied(true);
      toast.success(t("copiedMessage"));
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("toastClipboardError"));
    }
  }

  async function handleMarkContacted() {
    setSaving(true);
    try {
      await onUpdate(lead.id, {
        stage: stage === "new" || stage === "ready" ? "contacted" : stage,
        markContacted: true,
        notes,
        tagIds: selectedTagIds,
      });
      if (stage === "new" || stage === "ready") {
        setStage("contacted");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center lg:items-stretch lg:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <button
        type="button"
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="drawer-enter relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl lg:h-dvh lg:max-h-dvh lg:max-w-[920px] lg:rounded-none lg:border-l lg:border-t-0">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span className="font-mono font-semibold text-[var(--accent-ink)] tabular-nums">
                Score {lead.score}
              </span>
              <span>·</span>
              <span>{language === "pt" ? nicheDef.labelPt : nicheDef.labelEn}</span>
              {lead.googleRating !== null ? (
                <>
                  <span>·</span>
                  <span className="tabular-nums">
                    ★ {lead.googleRating.toFixed(1)} ({lead.googleReviewCount ?? 0})
                  </span>
                </>
              ) : null}
            </div>
            <h2 id="lead-modal-title" className="mt-0.5 truncate text-base font-bold sm:text-lg">
              {lead.name}
            </h2>
            {lead.address ? (
              <p className="truncate text-xs text-[var(--muted)]">{lead.address}</p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition hover:bg-[var(--bg-accent)]"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div
          className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] p-1 lg:hidden"
          role="tablist"
          aria-label="Lead sections"
        >
          {(
            [
              ["whatsapp", t("tabWhatsapp")],
              ["details", t("tabDetails")],
              ["history", t("tabHistory")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mobileTab === key}
              onClick={() => setMobileTab(key)}
              className={`min-h-9 rounded-lg px-2 text-xs font-semibold transition ${
                mobileTab === key
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                  : "text-[var(--muted)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto overscroll-contain p-4 sm:p-5 lg:grid-cols-12">
          <div
            className={`space-y-4 lg:col-span-7 ${
              mobileTab === "details" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold text-[var(--muted)]">
                {t("researchLinks")}:
              </span>
              <a
                href={lookups.google}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-7 rounded-md px-2.5 text-[11.5px]"
              >
                <Search size={12} aria-hidden="true" />
                Google
              </a>
              <a
                href={lookups.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-7 rounded-md px-2.5 text-[11.5px]"
              >
                <ExternalLink size={12} aria-hidden="true" />
                Instagram
              </a>
              <a
                href={lookups.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-7 rounded-md px-2.5 text-[11.5px]"
              >
                <ExternalLink size={12} aria-hidden="true" />
                Facebook
              </a>
              <a
                href={lookups.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-7 rounded-md px-2.5 text-[11.5px]"
              >
                <ExternalLink size={12} aria-hidden="true" />
                Maps
              </a>
              {lookups.agency ? (
                <a
                  href={lookups.agency}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary min-h-7 rounded-md px-2.5 text-[11.5px]"
                >
                  <Search size={12} aria-hidden="true" />
                  {agencyName}
                </a>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldStage")}
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as PipelineStage)}
                  className="control-select mt-1 w-full"
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {t(`stage_${st}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldSiteStatus")}
                <select
                  value={siteStatus}
                  onChange={(e) => setSiteStatus(e.target.value as SiteStatus)}
                  className="control-select mt-1 w-full"
                >
                  {SITE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`site_${st}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldName")}
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="control-input mt-1"
                />
              </label>

              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldNiche")}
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
                {t("fieldWebsite")}
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://..."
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
                {t("fieldFacebook")}
                <input
                  type="url"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  placeholder="https://facebook.com/..."
                  className="control-input mt-1"
                />
              </label>

              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldNeighborhood")}
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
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

              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldGroup")}
                <input
                  type="text"
                  value={campaignGroup}
                  onChange={(e) => setCampaignGroup(e.target.value)}
                  placeholder="Jampa · Aesthetics"
                  className="control-input mt-1"
                />
              </label>

              <div className="text-[11.5px] font-medium text-[var(--muted)]">
                <span>{t("fieldPackageEstimate")}</span>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  {[590, 1090, 1890].map((price) => (
                    <button
                      key={price}
                      type="button"
                      onClick={() => setEstimatedValueBrl(price)}
                      className={`h-9 rounded-lg border text-xs font-semibold tabular-nums transition ${
                        estimatedValueBrl === price
                          ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      R$ {price.toLocaleString("pt-BR")}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                  <Globe size={14} aria-hidden="true" />
                  {t("siteAuditSection")}
                </h3>
                <button
                  type="button"
                  onClick={() => void handleAuditClick()}
                  disabled={auditing || !websiteUrl.trim()}
                  className="btn-secondary min-h-8 px-2.5 text-xs"
                >
                  <RefreshCw size={12} className={auditing ? "animate-spin" : ""} aria-hidden="true" />
                  {auditing ? t("auditing") : t("auditNow")}
                </button>
              </div>

              {!websiteUrl.trim() ? (
                <p className="mt-2 text-xs text-[var(--muted)]">{t("noWebsiteNotice")}</p>
              ) : (
                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium">
                      {lead.siteHasHttps ? (
                        <ShieldCheck size={12} className="text-emerald-600" aria-hidden="true" />
                      ) : (
                        <ShieldAlert size={12} className="text-red-600" aria-hidden="true" />
                      )}
                      HTTPS:{" "}
                      {lead.siteHasHttps === null
                        ? "-"
                        : lead.siteHasHttps
                          ? t("fieldAuditHttpsOk")
                          : t("fieldAuditHttpsNo")}
                    </span>
                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium">
                      Mobile:{" "}
                      {lead.siteHasViewport === null
                        ? "-"
                        : lead.siteHasViewport
                          ? t("fieldAuditHttpsOk")
                          : t("fieldAuditMobileBad")}
                    </span>
                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium">
                      Stack: {lead.sitePlatform || "-"}
                    </span>
                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                      {t("fieldAuditFooter")} {lead.siteCopyrightYear ?? "-"}
                    </span>
                    {lead.siteResponseMs ? (
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] tabular-nums">
                        {lead.siteResponseMs}ms
                      </span>
                    ) : null}
                  </div>

                  <div className="grid items-end gap-2.5 pt-1 sm:grid-cols-2">
                    <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                      {t("agencyDetected")}
                      <input
                        type="text"
                        value={agencyName}
                        onChange={(e) => setAgencyName(e.target.value)}
                        placeholder="Ex.: Agência X"
                        className="control-input mt-1"
                      />
                    </label>
                    <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                      {t("monthlyStatusLabel")}
                      <select
                        value={agencyChargesMonthly}
                        onChange={(e) =>
                          setAgencyChargesMonthly(e.target.value as AgencyMonthlyStatus)
                        }
                        className="control-select mt-1 w-full"
                      >
                        <option value="unknown">{t("monthly_unknown")}</option>
                        <option value="yes">{t("monthly_yes")}</option>
                        <option value="no">{t("monthly_no")}</option>
                      </select>
                    </label>
                    <label className="block text-[11.5px] font-medium text-[var(--muted)] sm:col-span-2">
                      {t("fieldAgencyUrl")}
                      <input
                        type="url"
                        value={agencyUrl}
                        onChange={(e) => setAgencyUrl(e.target.value)}
                        placeholder="https://..."
                        className="control-input mt-1"
                      />
                    </label>
                  </div>

                  {lead.agencyFeeEvidence ? (
                    <p className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]">
                      <strong>{t("fieldEvidence")}</strong> {lead.agencyFeeEvidence}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div>
              <p className="text-[11.5px] font-medium text-[var(--muted)]">{t("tagsSectionLabel")}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11.5px] font-medium transition ${
                        active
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
              </div>
            </div>

            {stage === "lost" ? (
              <label className="block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldLostReason")}
                <input
                  type="text"
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder={t("fieldLostReasonPlaceholder")}
                  className="control-input mt-1"
                />
              </label>
            ) : null}

            <label className="block text-[11.5px] font-medium text-[var(--muted)]">
              {t("fieldNotes")}
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="control-input mt-1"
                placeholder={t("fieldNotesPlaceholder")}
              />
            </label>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <div
              className={`rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 ${
                mobileTab === "whatsapp" ? "block" : "hidden lg:block"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                  <MessageSquareText size={14} className="text-[var(--accent)]" aria-hidden="true" />
                  {t("fieldWhatsappTitle")}
                </h3>
              </div>
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">{t("manualOnlyHint")}</p>

              <div
                className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
                role="tablist"
                aria-label="Message templates"
              >
                {(
                  [
                    ["initial", t("tabInitial")],
                    ["followup_3d", t("tabFollowup3")],
                    ["followup_7d", t("tabFollowup7")],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={variant === key}
                    onClick={() => {
                      setVariant(key);
                      setCustomMessage("");
                    }}
                    className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                      variant === key
                        ? "bg-[var(--ink)] text-[var(--surface)]"
                        : "text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="mt-3 block text-[11.5px] font-medium text-[var(--muted)]">
                {t("fieldMessageReview")}
                <textarea
                  rows={9}
                  value={activeMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  className="control-input mt-1 font-sans text-xs leading-relaxed"
                />
              </label>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="btn-secondary w-full"
                >
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copied ? t("copiedMessage") : t("copyMessage")}
                </button>
                {whatsappHref ? (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary w-full"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    {t("openWhatsApp")}
                  </a>
                ) : (
                  <span className="inline-flex items-center justify-center rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">
                    {t("fieldNoPhone")}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleMarkContacted()}
                className="btn-secondary mt-2 w-full"
              >
                <CheckCircle2 size={14} className="text-emerald-600" aria-hidden="true" />
                {t("markContacted")}
              </button>
            </div>

            <div
              className={`rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 ${
                mobileTab === "history" ? "block" : "hidden lg:block"
              }`}
            >
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {t("activityTimeline")}
              </h3>
              {lead.activities.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--muted)]">{t("fieldNoActivities")}</p>
              ) : (
                <ul className="mt-2.5 space-y-2 text-xs">
                  {lead.activities.slice(0, 8).map((act) => (
                    <li
                      key={act.id}
                      className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-1.5 last:border-0"
                    >
                      <span>{act.summary}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                        {new Date(act.createdAt).toLocaleDateString("pt-BR")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={() => {
              if (window.confirm(t("confirmDelete"))) {
                void onDelete(lead.id);
              }
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-500/10"
          >
            <Trash2 size={14} aria-hidden="true" />
            {t("deleteLead")}
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t("close")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="btn-primary"
            >
              {saving ? "..." : t("saveChanges")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
