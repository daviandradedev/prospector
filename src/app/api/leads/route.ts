import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, requireSessionUser } from "@/lib/api/http";
import { parseCsvLeads } from "@/lib/csv-import";
import { normalizeBrazilianPhone } from "@/lib/message-templates";
import { getNicheById, isExcludedBusiness } from "@/lib/niches";
import { classifyInitialSiteStatus } from "@/lib/places-scanner";
import { applyAuditToLead, createLeadsDeduplicated } from "@/lib/repository";
import { auditBusinessWebsite } from "@/lib/site-auditor";
import type { NicheId } from "@/lib/types";

const nicheEnum = z.enum([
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
]);

const singleLeadSchema = z.object({
  mode: z.literal("single").optional(),
  name: z.string().trim().min(2).max(160),
  niche: nicheEnum,
  city: z.string().trim().min(2).max(80).default("João Pessoa"),
  neighborhood: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(240).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  websiteUrl: z.string().trim().max(300).optional().default(""),
  instagramHandle: z.string().trim().max(120).optional().default(""),
  facebookUrl: z.string().trim().max(300).optional().default(""),
  campaignGroup: z.string().trim().max(100).optional().default(""),
  estimatedValueBrl: z.number().int().min(100).max(50000).optional(),
  notes: z.string().trim().max(2000).optional().default(""),
  autoAudit: z.boolean().optional().default(true),
});

const csvSchema = z.object({
  mode: z.literal("csv"),
  csvText: z.string().min(3).max(200_000),
  defaultNiche: nicheEnum,
  defaultCity: z.string().trim().min(2).max(80).default("João Pessoa"),
  campaignGroup: z.string().trim().max(100).optional().default(""),
});

const bodySchema = z.union([csvSchema, singleLeadSchema]);

export async function POST(request: Request) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const bodyResult = await parseJsonBody(request, bodySchema);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    if (bodyResult.data.mode === "csv") {
      const parsed = parseCsvLeads(bodyResult.data.csvText, {
        niche: bodyResult.data.defaultNiche as NicheId,
        city: bodyResult.data.defaultCity,
      });
      const result = await createLeadsDeduplicated(
        authResult.user.id,
        parsed.leads.map((item) => ({
          name: item.name,
          niche: item.niche,
          city: item.city,
          neighborhood: item.neighborhood,
          address: item.address,
          phone: item.phone,
          whatsappDigits: item.whatsappDigits,
          websiteUrl: item.websiteUrl,
          instagramHandle: item.instagramHandle,
          facebookUrl: item.facebookUrl,
          notes: item.notes,
          siteStatus: item.siteStatus,
          score: item.score,
          estimatedValueBrl: item.estimatedValueBrl,
          campaignGroup: bodyResult.data.campaignGroup,
          tagNames:
            item.siteStatus === "no_site"
              ? ["sem-site"]
              : item.siteStatus === "social_only"
                ? ["so-redes"]
                : [],
        })),
      );
      return NextResponse.json({
        created: result.created,
        duplicates: result.duplicates,
        excluded: parsed.skippedExcluded,
      });
    }

    const input = bodyResult.data;
    if (isExcludedBusiness(input.name)) {
      return NextResponse.json(
        { error: "Business type excluded (e-commerce / restaurant / retail filter)" },
        { status: 400 },
      );
    }

    const nicheDef = getNicheById(input.niche);
    const whatsappDigits = normalizeBrazilianPhone(input.phone);
    const siteStatus = classifyInitialSiteStatus(input.websiteUrl);
    const result = await createLeadsDeduplicated(authResult.user.id, [
      {
        name: input.name,
        niche: input.niche,
        city: input.city,
        neighborhood: input.neighborhood,
        address: input.address,
        phone: input.phone,
        whatsappDigits,
        websiteUrl: input.websiteUrl,
        instagramHandle: input.instagramHandle,
        facebookUrl: input.facebookUrl,
        campaignGroup: input.campaignGroup,
        estimatedValueBrl: input.estimatedValueBrl ?? nicheDef.defaultPackageBrl,
        notes: input.notes,
        siteStatus,
        stage: "ready",
        tagNames:
          siteStatus === "no_site"
            ? ["sem-site"]
            : siteStatus === "social_only"
              ? ["so-redes"]
              : [],
      },
    ]);

    let createdLead = result.created[0] ?? null;
    if (createdLead && input.autoAudit && createdLead.websiteUrl) {
      const audit = await auditBusinessWebsite(createdLead.websiteUrl);
      createdLead = (await applyAuditToLead(authResult.user.id, createdLead.id, audit)) ?? createdLead;
    }

    return NextResponse.json({
      lead: createdLead,
      duplicates: result.duplicates,
    });
  } catch {
    return NextResponse.json({ error: "Failed to save lead" }, { status: 500 });
  }
}
