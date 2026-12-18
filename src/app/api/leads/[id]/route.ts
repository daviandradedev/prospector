import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, requireSessionUser } from "@/lib/api/http";
import { normalizeBrazilianPhone } from "@/lib/message-templates";
import { deleteLeadForOwner, updateLeadForOwner } from "@/lib/repository";

const patchSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  niche: z
    .enum([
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
    ])
    .optional(),
  city: z.string().trim().max(80).optional(),
  neighborhood: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  websiteUrl: z.string().trim().max(300).optional(),
  instagramHandle: z.string().trim().max(120).optional(),
  facebookUrl: z.string().trim().max(300).optional(),
  siteStatus: z
    .enum(["no_site", "social_only", "site_outdated", "agency_monthly", "has_site"])
    .optional(),
  agencyName: z.string().trim().max(120).optional(),
  agencyUrl: z.string().trim().max(300).optional(),
  agencyChargesMonthly: z.enum(["yes", "no", "unknown"]).optional(),
  agencyFeeEvidence: z.string().trim().max(500).optional(),
  stage: z
    .enum(["new", "ready", "contacted", "replied", "preview_sent", "won", "no_reply", "lost"])
    .optional(),
  campaignGroup: z.string().trim().max(100).optional(),
  estimatedValueBrl: z.number().int().min(0).max(50000).optional(),
  lostReason: z.string().trim().max(240).optional(),
  notes: z.string().trim().max(4000).optional(),
  tagIds: z.array(z.string()).max(20).optional(),
  markContacted: z.boolean().optional(),
  activityNote: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const bodyResult = await parseJsonBody(request, patchSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const { id } = await context.params;
  const patch = bodyResult.data;

  try {
    const updated = await updateLeadForOwner(authResult.user.id, id, {
      ...patch,
      ...(typeof patch.phone === "string"
        ? { whatsappDigits: normalizeBrazilianPhone(patch.phone) }
        : {}),
    });
    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    return NextResponse.json({ lead: updated });
  } catch {
    return NextResponse.json({ error: "Failed to update lead" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const { id } = await context.params;
  try {
    const deleted = await deleteLeadForOwner(authResult.user.id, id);
    if (!deleted) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete lead" }, { status: 500 });
  }
}
