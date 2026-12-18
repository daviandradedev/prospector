export type PipelineStage =
  | "new"
  | "ready"
  | "contacted"
  | "replied"
  | "preview_sent"
  | "won"
  | "no_reply"
  | "lost";

export type SiteStatus =
  | "no_site"
  | "social_only"
  | "site_outdated"
  | "agency_monthly"
  | "has_site";

export type AgencyMonthlyStatus = "yes" | "no" | "unknown";

export type NicheId =
  | "advogados"
  | "dentistas"
  | "estetica"
  | "psicologos"
  | "fisio_nutri"
  | "flats_pousadas"
  | "arquitetura"
  | "contabilidade"
  | "imoveis"
  | "veterinaria"
  | "beleza_auto";

export type LeadTag = {
  id: string;
  name: string;
  color: string;
};

export type LeadActivity = {
  id: string;
  leadId: string;
  kind: "created" | "stage_change" | "audited" | "contacted" | "note";
  summary: string;
  createdAt: string;
};

export type Lead = {
  id: string;
  googlePlaceId: string | null;
  name: string;
  niche: NicheId;
  city: string;
  neighborhood: string;
  address: string;
  phone: string;
  whatsappDigits: string;
  websiteUrl: string;
  googleMapsUrl: string;
  instagramHandle: string;
  facebookUrl: string;
  googleRating: number | null;
  googleReviewCount: number | null;
  siteStatus: SiteStatus;
  sitePlatform: string;
  siteHasHttps: boolean | null;
  siteHasViewport: boolean | null;
  siteCopyrightYear: number | null;
  siteResponseMs: number | null;
  agencyName: string;
  agencyUrl: string;
  agencyChargesMonthly: AgencyMonthlyStatus;
  agencyFeeEvidence: string;
  stage: PipelineStage;
  campaignGroup: string;
  score: number;
  estimatedValueBrl: number;
  lostReason: string;
  notes: string;
  tagIds: string[];
  lastContactedAt: string | null;
  lastAuditedAt: string | null;
  createdAt: string;
  updatedAt: string;
  activities: LeadActivity[];
};

export type SiteAuditResult = {
  siteStatus: SiteStatus;
  sitePlatform: string;
  siteHasHttps: boolean | null;
  siteHasViewport: boolean | null;
  siteCopyrightYear: number | null;
  siteResponseMs: number | null;
  instagramHandle: string;
  facebookUrl: string;
  whatsappDigits: string;
  agencyName: string;
  agencyUrl: string;
  agencyChargesMonthly: AgencyMonthlyStatus;
  agencyFeeEvidence: string;
  suggestedTagNames: string[];
};

export type WorkspacePayload = {
  mode: "cloud" | "visitor";
  userEmail: string | null;
  hasGooglePlacesKey: boolean;
  leads: Lead[];
  tags: LeadTag[];
};

export const PIPELINE_STAGES: readonly PipelineStage[] = [
  "new",
  "ready",
  "contacted",
  "replied",
  "preview_sent",
  "won",
  "no_reply",
  "lost",
];

export const SITE_STATUSES: readonly SiteStatus[] = [
  "no_site",
  "social_only",
  "site_outdated",
  "agency_monthly",
  "has_site",
];

export const DEFAULT_DAILY_CONTACT_GOAL = 20;
