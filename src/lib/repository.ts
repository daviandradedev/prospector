import crypto from "node:crypto";
import type { Pool } from "pg";
import { getAppPool } from "@/lib/db";
import { DEFAULT_TAGS } from "@/lib/demo-data";
import { computeLeadScore } from "@/lib/places-scanner";
import type {
  AgencyMonthlyStatus,
  Lead,
  LeadActivity,
  LeadTag,
  NicheId,
  PipelineStage,
  SiteAuditResult,
  SiteStatus,
} from "@/lib/types";

let schemaPromise: Promise<void> | null = null;

async function ensureSchema(pool: Pool): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS prospector_tags (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          name TEXT NOT NULL,
          color TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(owner_id, name)
        );

        CREATE TABLE IF NOT EXISTS prospector_leads (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          google_place_id TEXT,
          name TEXT NOT NULL,
          niche TEXT NOT NULL,
          city TEXT NOT NULL,
          neighborhood TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          whatsapp_digits TEXT NOT NULL DEFAULT '',
          website_url TEXT NOT NULL DEFAULT '',
          google_maps_url TEXT NOT NULL DEFAULT '',
          instagram_handle TEXT NOT NULL DEFAULT '',
          facebook_url TEXT NOT NULL DEFAULT '',
          google_rating DOUBLE PRECISION,
          google_review_count INTEGER,
          site_status TEXT NOT NULL DEFAULT 'no_site',
          site_platform TEXT NOT NULL DEFAULT '',
          site_has_https BOOLEAN,
          site_has_viewport BOOLEAN,
          site_copyright_year INTEGER,
          site_response_ms INTEGER,
          agency_name TEXT NOT NULL DEFAULT '',
          agency_url TEXT NOT NULL DEFAULT '',
          agency_charges_monthly TEXT NOT NULL DEFAULT 'unknown',
          agency_fee_evidence TEXT NOT NULL DEFAULT '',
          stage TEXT NOT NULL DEFAULT 'new',
          campaign_group TEXT NOT NULL DEFAULT '',
          score INTEGER NOT NULL DEFAULT 50,
          estimated_value_brl INTEGER NOT NULL DEFAULT 590,
          lost_reason TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          last_contacted_at TIMESTAMPTZ,
          last_audited_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_prospector_leads_owner ON prospector_leads(owner_id);
        CREATE INDEX IF NOT EXISTS idx_prospector_leads_place ON prospector_leads(owner_id, google_place_id);

        CREATE TABLE IF NOT EXISTS prospector_lead_tags (
          lead_id TEXT NOT NULL REFERENCES prospector_leads(id) ON DELETE CASCADE,
          tag_id TEXT NOT NULL REFERENCES prospector_tags(id) ON DELETE CASCADE,
          PRIMARY KEY (lead_id, tag_id)
        );

        CREATE TABLE IF NOT EXISTS prospector_activities (
          id TEXT PRIMARY KEY,
          lead_id TEXT NOT NULL REFERENCES prospector_leads(id) ON DELETE CASCADE,
          owner_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          summary TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_prospector_activities_lead ON prospector_activities(lead_id);
      `);
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
}

function requirePool(): Pool {
  const pool = getAppPool();
  if (!pool) {
    throw new Error("DATABASE_URL is not configured");
  }
  return pool;
}

async function seedDefaultTagsForOwner(pool: Pool, ownerId: string): Promise<void> {
  for (const tag of DEFAULT_TAGS) {
    const id = `${ownerId.slice(0, 8)}-${tag.id}`;
    await pool.query(
      `INSERT INTO prospector_tags (id, owner_id, name, color)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (owner_id, name) DO NOTHING`,
      [id, ownerId, tag.name, tag.color],
    );
  }
}

type LeadRow = {
  id: string;
  google_place_id: string | null;
  name: string;
  niche: string;
  city: string;
  neighborhood: string;
  address: string;
  phone: string;
  whatsapp_digits: string;
  website_url: string;
  google_maps_url: string;
  instagram_handle: string;
  facebook_url: string;
  google_rating: number | null;
  google_review_count: number | null;
  site_status: string;
  site_platform: string;
  site_has_https: boolean | null;
  site_has_viewport: boolean | null;
  site_copyright_year: number | null;
  site_response_ms: number | null;
  agency_name: string;
  agency_url: string;
  agency_charges_monthly: string;
  agency_fee_evidence: string;
  stage: string;
  campaign_group: string;
  score: number;
  estimated_value_brl: number;
  lost_reason: string;
  notes: string;
  last_contacted_at: Date | null;
  last_audited_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

function mapLeadRow(
  row: LeadRow,
  tagIds: string[],
  activities: LeadActivity[],
): Lead {
  return {
    id: row.id,
    googlePlaceId: row.google_place_id,
    name: row.name,
    niche: row.niche as NicheId,
    city: row.city,
    neighborhood: row.neighborhood,
    address: row.address,
    phone: row.phone,
    whatsappDigits: row.whatsapp_digits,
    websiteUrl: row.website_url,
    googleMapsUrl: row.google_maps_url,
    instagramHandle: row.instagram_handle,
    facebookUrl: row.facebook_url,
    googleRating: row.google_rating,
    googleReviewCount: row.google_review_count,
    siteStatus: row.site_status as SiteStatus,
    sitePlatform: row.site_platform,
    siteHasHttps: row.site_has_https,
    siteHasViewport: row.site_has_viewport,
    siteCopyrightYear: row.site_copyright_year,
    siteResponseMs: row.site_response_ms,
    agencyName: row.agency_name,
    agencyUrl: row.agency_url,
    agencyChargesMonthly: row.agency_charges_monthly as AgencyMonthlyStatus,
    agencyFeeEvidence: row.agency_fee_evidence,
    stage: row.stage as PipelineStage,
    campaignGroup: row.campaign_group,
    score: row.score,
    estimatedValueBrl: row.estimated_value_brl,
    lostReason: row.lost_reason,
    notes: row.notes,
    tagIds,
    lastContactedAt: row.last_contacted_at ? row.last_contacted_at.toISOString() : null,
    lastAuditedAt: row.last_audited_at ? row.last_audited_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    activities,
  };
}

export async function listWorkspaceForOwner(ownerId: string): Promise<{
  leads: Lead[];
  tags: LeadTag[];
}> {
  const pool = requirePool();
  await ensureSchema(pool);
  await seedDefaultTagsForOwner(pool, ownerId);

  const [tagsRes, leadsRes, linksRes, actRes] = await Promise.all([
    pool.query<{ id: string; name: string; color: string }>(
      `SELECT id, name, color FROM prospector_tags WHERE owner_id = $1 ORDER BY name ASC`,
      [ownerId],
    ),
    pool.query<LeadRow>(
      `SELECT * FROM prospector_leads WHERE owner_id = $1 ORDER BY score DESC, updated_at DESC`,
      [ownerId],
    ),
    pool.query<{ lead_id: string; tag_id: string }>(
      `SELECT lt.lead_id, lt.tag_id
       FROM prospector_lead_tags lt
       INNER JOIN prospector_leads l ON l.id = lt.lead_id
       WHERE l.owner_id = $1`,
      [ownerId],
    ),
    pool.query<{ id: string; lead_id: string; kind: string; summary: string; created_at: Date }>(
      `SELECT id, lead_id, kind, summary, created_at
       FROM prospector_activities
       WHERE owner_id = $1
       ORDER BY created_at DESC`,
      [ownerId],
    ),
  ]);

  const tagMap = new Map<string, string[]>();
  for (const link of linksRes.rows) {
    const existing = tagMap.get(link.lead_id) ?? [];
    existing.push(link.tag_id);
    tagMap.set(link.lead_id, existing);
  }

  const activityMap = new Map<string, LeadActivity[]>();
  for (const act of actRes.rows) {
    const existing = activityMap.get(act.lead_id) ?? [];
    if (existing.length < 25) {
      existing.push({
        id: act.id,
        leadId: act.lead_id,
        kind: act.kind as LeadActivity["kind"],
        summary: act.summary,
        createdAt: act.created_at.toISOString(),
      });
      activityMap.set(act.lead_id, existing);
    }
  }

  return {
    tags: tagsRes.rows,
    leads: leadsRes.rows.map((row) =>
      mapLeadRow(row, tagMap.get(row.id) ?? [], activityMap.get(row.id) ?? []),
    ),
  };
}

export type CreateLeadInput = {
  googlePlaceId?: string | null;
  name: string;
  niche: NicheId;
  city: string;
  neighborhood?: string;
  address?: string;
  phone?: string;
  whatsappDigits?: string;
  websiteUrl?: string;
  googleMapsUrl?: string;
  instagramHandle?: string;
  facebookUrl?: string;
  googleRating?: number | null;
  googleReviewCount?: number | null;
  siteStatus?: SiteStatus;
  stage?: PipelineStage;
  campaignGroup?: string;
  score?: number;
  estimatedValueBrl?: number;
  notes?: string;
  tagNames?: string[];
};

export async function createLeadsDeduplicated(
  ownerId: string,
  inputs: CreateLeadInput[],
): Promise<{ created: Lead[]; duplicates: number }> {
  const pool = requirePool();
  await ensureSchema(pool);
  await seedDefaultTagsForOwner(pool, ownerId);

  const existingRes = await pool.query<{
    google_place_id: string | null;
    whatsapp_digits: string;
    name: string;
    city: string;
  }>(
    `SELECT google_place_id, whatsapp_digits, name, city FROM prospector_leads WHERE owner_id = $1`,
    [ownerId],
  );

  const seenPlaceIds = new Set(
    existingRes.rows.map((r) => r.google_place_id).filter(Boolean) as string[],
  );
  const seenPhones = new Set(existingRes.rows.map((r) => r.whatsapp_digits).filter(Boolean));
  const seenNameCity = new Set(
    existingRes.rows.map((r) => `${r.name.toLowerCase()}::${r.city.toLowerCase()}`),
  );

  const tagsRes = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM prospector_tags WHERE owner_id = $1`,
    [ownerId],
  );
  const tagNameToId = new Map(tagsRes.rows.map((t) => [t.name.toLowerCase(), t.id]));

  const createdIds: string[] = [];
  let duplicates = 0;

  for (const item of inputs) {
    const placeId = item.googlePlaceId?.trim() || null;
    const phoneKey = item.whatsappDigits?.trim() || "";
    const nameCityKey = `${item.name.trim().toLowerCase()}::${item.city.trim().toLowerCase()}`;

    if (
      (placeId && seenPlaceIds.has(placeId)) ||
      (phoneKey && seenPhones.has(phoneKey)) ||
      seenNameCity.has(nameCityKey)
    ) {
      duplicates += 1;
      continue;
    }

    if (placeId) seenPlaceIds.add(placeId);
    if (phoneKey) seenPhones.add(phoneKey);
    seenNameCity.add(nameCityKey);

    const id = crypto.randomUUID();
    const siteStatus = item.siteStatus ?? "no_site";
    const score =
      item.score ??
      computeLeadScore({
        siteStatus,
        googleRating: item.googleRating ?? null,
        googleReviewCount: item.googleReviewCount ?? null,
        whatsappDigits: phoneKey,
      });

    await pool.query(
      `INSERT INTO prospector_leads (
        id, owner_id, google_place_id, name, niche, city, neighborhood, address,
        phone, whatsapp_digits, website_url, google_maps_url, instagram_handle,
        facebook_url, google_rating, google_review_count, site_status, stage,
        campaign_group, score, estimated_value_brl, notes
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20, $21, $22
      )`,
      [
        id,
        ownerId,
        placeId,
        item.name.trim(),
        item.niche,
        item.city.trim() || "João Pessoa",
        item.neighborhood?.trim() || "",
        item.address?.trim() || "",
        item.phone?.trim() || "",
        phoneKey,
        item.websiteUrl?.trim() || "",
        item.googleMapsUrl?.trim() || "",
        item.instagramHandle?.trim() || "",
        item.facebookUrl?.trim() || "",
        item.googleRating ?? null,
        item.googleReviewCount ?? null,
        siteStatus,
        item.stage ?? "new",
        item.campaignGroup?.trim() || "",
        score,
        item.estimatedValueBrl ?? 590,
        item.notes?.trim() || "",
      ],
    );

    const tagIds = (item.tagNames ?? [])
      .map((name) => tagNameToId.get(name.toLowerCase()))
      .filter((tagId): tagId is string => Boolean(tagId));

    for (const tagId of tagIds) {
      await pool.query(
        `INSERT INTO prospector_lead_tags (lead_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [id, tagId],
      );
    }

    await pool.query(
      `INSERT INTO prospector_activities (id, lead_id, owner_id, kind, summary)
       VALUES ($1, $2, $3, 'created', $4)`,
      [crypto.randomUUID(), id, ownerId, `Lead added (${siteStatus}).`],
    );

    createdIds.push(id);
  }

  if (createdIds.length === 0) {
    return { created: [], duplicates };
  }

  const workspace = await listWorkspaceForOwner(ownerId);
  const createdSet = new Set(createdIds);
  return {
    created: workspace.leads.filter((lead) => createdSet.has(lead.id)),
    duplicates,
  };
}

export async function updateLeadForOwner(
  ownerId: string,
  leadId: string,
  patch: Partial<{
    name: string;
    niche: NicheId;
    city: string;
    neighborhood: string;
    phone: string;
    whatsappDigits: string;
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
    activityNote: string;
  }>,
): Promise<Lead | null> {
  const pool = requirePool();
  await ensureSchema(pool);

  const currentRes = await pool.query<LeadRow>(
    `SELECT * FROM prospector_leads WHERE id = $1 AND owner_id = $2`,
    [leadId, ownerId],
  );
  const current = currentRes.rows[0];
  if (!current) return null;

  const nextSiteStatus = patch.siteStatus ?? (current.site_status as SiteStatus);
  const nextWhatsapp = patch.whatsappDigits ?? current.whatsapp_digits;
  const nextStage = patch.markContacted
    ? current.stage === "new" || current.stage === "ready"
      ? "contacted"
      : (patch.stage ?? (current.stage as PipelineStage))
    : (patch.stage ?? (current.stage as PipelineStage));

  const nextScore = computeLeadScore({
    siteStatus: nextSiteStatus,
    googleRating: current.google_rating,
    googleReviewCount: current.google_review_count,
    whatsappDigits: nextWhatsapp,
  });

  await pool.query(
    `UPDATE prospector_leads SET
      name = $3,
      niche = $4,
      city = $5,
      neighborhood = $6,
      phone = $7,
      whatsapp_digits = $8,
      website_url = $9,
      instagram_handle = $10,
      facebook_url = $11,
      site_status = $12,
      agency_name = $13,
      agency_url = $14,
      agency_charges_monthly = $15,
      agency_fee_evidence = $16,
      stage = $17,
      campaign_group = $18,
      estimated_value_brl = $19,
      lost_reason = $20,
      notes = $21,
      score = $22,
      last_contacted_at = CASE WHEN $23 THEN NOW() ELSE last_contacted_at END,
      updated_at = NOW()
     WHERE id = $1 AND owner_id = $2`,
    [
      leadId,
      ownerId,
      patch.name ?? current.name,
      patch.niche ?? current.niche,
      patch.city ?? current.city,
      patch.neighborhood ?? current.neighborhood,
      patch.phone ?? current.phone,
      nextWhatsapp,
      patch.websiteUrl ?? current.website_url,
      patch.instagramHandle ?? current.instagram_handle,
      patch.facebookUrl ?? current.facebook_url,
      nextSiteStatus,
      patch.agencyName ?? current.agency_name,
      patch.agencyUrl ?? current.agency_url,
      patch.agencyChargesMonthly ?? current.agency_charges_monthly,
      patch.agencyFeeEvidence ?? current.agency_fee_evidence,
      nextStage,
      patch.campaignGroup ?? current.campaign_group,
      patch.estimatedValueBrl ?? current.estimated_value_brl,
      patch.lostReason ?? current.lost_reason,
      patch.notes ?? current.notes,
      nextScore,
      Boolean(patch.markContacted),
    ],
  );

  if (Array.isArray(patch.tagIds)) {
    await pool.query(`DELETE FROM prospector_lead_tags WHERE lead_id = $1`, [leadId]);
    for (const tagId of patch.tagIds) {
      await pool.query(
        `INSERT INTO prospector_lead_tags (lead_id, tag_id)
         SELECT $1, id FROM prospector_tags WHERE id = $2 AND owner_id = $3
         ON CONFLICT DO NOTHING`,
        [leadId, tagId, ownerId],
      );
    }
  }

  if (patch.markContacted) {
    await pool.query(
      `INSERT INTO prospector_activities (id, lead_id, owner_id, kind, summary)
       VALUES ($1, $2, $3, 'contacted', 'WhatsApp outreach marked as sent.')`,
      [crypto.randomUUID(), leadId, ownerId],
    );
  } else if (patch.stage && patch.stage !== current.stage) {
    await pool.query(
      `INSERT INTO prospector_activities (id, lead_id, owner_id, kind, summary)
       VALUES ($1, $2, $3, 'stage_change', $4)`,
      [crypto.randomUUID(), leadId, ownerId, `Stage changed from ${current.stage} to ${patch.stage}.`],
    );
  }

  if (patch.activityNote?.trim()) {
    await pool.query(
      `INSERT INTO prospector_activities (id, lead_id, owner_id, kind, summary)
       VALUES ($1, $2, $3, 'note', $4)`,
      [crypto.randomUUID(), leadId, ownerId, patch.activityNote.trim()],
    );
  }

  const workspace = await listWorkspaceForOwner(ownerId);
  return workspace.leads.find((lead) => lead.id === leadId) ?? null;
}

export async function applyAuditToLead(
  ownerId: string,
  leadId: string,
  audit: SiteAuditResult,
): Promise<Lead | null> {
  const pool = requirePool();
  await ensureSchema(pool);

  const currentRes = await pool.query<LeadRow>(
    `SELECT * FROM prospector_leads WHERE id = $1 AND owner_id = $2`,
    [leadId, ownerId],
  );
  const current = currentRes.rows[0];
  if (!current) return null;

  const nextWhatsapp = current.whatsapp_digits || audit.whatsappDigits;
  const nextScore = computeLeadScore({
    siteStatus: audit.siteStatus,
    googleRating: current.google_rating,
    googleReviewCount: current.google_review_count,
    whatsappDigits: nextWhatsapp,
  });

  await pool.query(
    `UPDATE prospector_leads SET
      site_status = $3,
      site_platform = $4,
      site_has_https = $5,
      site_has_viewport = $6,
      site_copyright_year = $7,
      site_response_ms = $8,
      instagram_handle = CASE WHEN instagram_handle = '' THEN $9 ELSE instagram_handle END,
      facebook_url = CASE WHEN facebook_url = '' THEN $10 ELSE facebook_url END,
      whatsapp_digits = CASE WHEN whatsapp_digits = '' THEN $11 ELSE whatsapp_digits END,
      agency_name = $12,
      agency_url = $13,
      agency_charges_monthly = $14,
      agency_fee_evidence = $15,
      score = $16,
      last_audited_at = NOW(),
      updated_at = NOW()
     WHERE id = $1 AND owner_id = $2`,
    [
      leadId,
      ownerId,
      audit.siteStatus,
      audit.sitePlatform,
      audit.siteHasHttps,
      audit.siteHasViewport,
      audit.siteCopyrightYear,
      audit.siteResponseMs,
      audit.instagramHandle,
      audit.facebookUrl,
      audit.whatsappDigits,
      audit.agencyName,
      audit.agencyUrl,
      audit.agencyChargesMonthly,
      audit.agencyFeeEvidence,
      nextScore,
    ],
  );

  if (audit.suggestedTagNames.length > 0) {
    const tagsRes = await pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM prospector_tags WHERE owner_id = $1`,
      [ownerId],
    );
    const map = new Map(tagsRes.rows.map((t) => [t.name.toLowerCase(), t.id]));
    for (const tagName of audit.suggestedTagNames) {
      const tagId = map.get(tagName.toLowerCase());
      if (tagId) {
        await pool.query(
          `INSERT INTO prospector_lead_tags (lead_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [leadId, tagId],
        );
      }
    }
  }

  const agencyNote = audit.agencyName
    ? ` Agency: ${audit.agencyName} (monthly=${audit.agencyChargesMonthly}).`
    : "";
  await pool.query(
    `INSERT INTO prospector_activities (id, lead_id, owner_id, kind, summary)
     VALUES ($1, $2, $3, 'audited', $4)`,
    [
      crypto.randomUUID(),
      leadId,
      ownerId,
      `Audited website: ${audit.siteStatus}${audit.sitePlatform ? ` (${audit.sitePlatform})` : ""}.${agencyNote}`,
    ],
  );

  const workspace = await listWorkspaceForOwner(ownerId);
  return workspace.leads.find((lead) => lead.id === leadId) ?? null;
}

export async function deleteLeadForOwner(ownerId: string, leadId: string): Promise<boolean> {
  const pool = requirePool();
  await ensureSchema(pool);
  const res = await pool.query(
    `DELETE FROM prospector_leads WHERE id = $1 AND owner_id = $2`,
    [leadId, ownerId],
  );
  return (res.rowCount ?? 0) > 0;
}

export async function createTagForOwner(
  ownerId: string,
  name: string,
  color: string,
): Promise<LeadTag> {
  const pool = requirePool();
  await ensureSchema(pool);
  const cleanName = name.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 32);
  const id = crypto.randomUUID();
  const res = await pool.query<{ id: string; name: string; color: string }>(
    `INSERT INTO prospector_tags (id, owner_id, name, color)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (owner_id, name) DO UPDATE SET color = EXCLUDED.color
     RETURNING id, name, color`,
    [id, ownerId, cleanName, color],
  );
  return res.rows[0]!;
}

export async function deleteTagForOwner(ownerId: string, tagId: string): Promise<boolean> {
  const pool = requirePool();
  await ensureSchema(pool);
  const res = await pool.query(
    `DELETE FROM prospector_tags WHERE id = $1 AND owner_id = $2`,
    [tagId, ownerId],
  );
  return (res.rowCount ?? 0) > 0;
}
