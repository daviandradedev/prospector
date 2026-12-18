import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, requireSessionUser } from "@/lib/api/http";
import { searchGooglePlacesLeads } from "@/lib/places-scanner";
import { applyAuditToLead, createLeadsDeduplicated } from "@/lib/repository";
import { auditBusinessWebsite } from "@/lib/site-auditor";
import type { Lead } from "@/lib/types";

const scanSchema = z.object({
  niche: z.enum([
    "advogados",
    "dentistas",
    "estetica",
    "psicologos",
    "fisio_nutri",
    "flats_pousadas",
    "arquitetura",
    "contabilidade",
    "imoveis",
    "veterinaria",
    "beleza_auto",
  ]),
  city: z.string().trim().min(2).max(80).default("João Pessoa"),
  neighborhood: z.string().trim().max(80).default(""),
  customQuery: z.string().trim().max(120).optional().default(""),
  queryIndex: z.number().int().min(0).max(10).optional().default(0),
  pageToken: z.string().trim().max(1200).optional(),
  campaignGroup: z.string().trim().max(100).optional().default(""),
  maxResults: z.number().int().min(5).max(20).optional().default(20),
  auditWebsites: z.boolean().optional().default(true),
});

async function auditLeadsInBatches(
  userId: string,
  leads: Lead[],
  auditWebsites: boolean,
): Promise<Lead[]> {
  if (!auditWebsites || leads.length === 0) return leads;
  const audited: Lead[] = [];
  const batchSize = 4;

  for (let i = 0; i < leads.length; i += batchSize) {
    const slice = leads.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      slice.map(async (lead) => {
        if (!lead.websiteUrl) return lead;
        try {
          const audit = await auditBusinessWebsite(lead.websiteUrl);
          return (await applyAuditToLead(userId, lead.id, audit)) ?? lead;
        } catch {
          return lead;
        }
      }),
    );
    audited.push(...batchResults);
  }

  return audited;
}

export async function POST(request: Request) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const bodyResult = await parseJsonBody(request, scanSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY is not configured", code: "PLACES_KEY_MISSING" },
      { status: 503 },
    );
  }

  try {
    const scanPage = await searchGooglePlacesLeads({
      niche: bodyResult.data.niche,
      city: bodyResult.data.city,
      neighborhood: bodyResult.data.neighborhood,
      customQuery: bodyResult.data.customQuery,
      queryIndex: bodyResult.data.queryIndex,
      pageToken: bodyResult.data.pageToken,
      maxResults: bodyResult.data.maxResults,
      apiKey,
    });

    const groupLabel =
      bodyResult.data.campaignGroup ||
      [bodyResult.data.city, bodyResult.data.neighborhood, bodyResult.data.niche]
        .filter(Boolean)
        .join(" · ");

    const { created, duplicates } = await createLeadsDeduplicated(
      authResult.user.id,
      scanPage.candidates.map((candidate) => ({
        googlePlaceId: candidate.googlePlaceId,
        name: candidate.name,
        niche: candidate.niche,
        city: candidate.city,
        neighborhood: candidate.neighborhood,
        address: candidate.address,
        phone: candidate.phone,
        whatsappDigits: candidate.whatsappDigits,
        websiteUrl: candidate.websiteUrl,
        googleMapsUrl: candidate.googleMapsUrl,
        googleRating: candidate.googleRating,
        googleReviewCount: candidate.googleReviewCount,
        siteStatus: candidate.siteStatus,
        stage: "new",
        campaignGroup: groupLabel,
        score: candidate.score,
        estimatedValueBrl: candidate.estimatedValueBrl,
        tagNames: candidate.suggestedTagNames,
      })),
    );

    const auditedLeads = await auditLeadsInBatches(
      authResult.user.id,
      created,
      bodyResult.data.auditWebsites,
    );

    return NextResponse.json({
      scannedCount: scanPage.candidates.length,
      created: auditedLeads,
      duplicates,
      nextPageToken: scanPage.nextPageToken,
      hasMore: Boolean(scanPage.nextPageToken),
      textQuery: scanPage.textQuery,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scan failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
