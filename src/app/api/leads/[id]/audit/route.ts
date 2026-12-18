import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/lib/api/auth";
import { parseJsonBody } from "@/lib/api/http";
import { getAppPool } from "@/lib/db";
import { applyAuditToLead } from "@/lib/repository";
import { auditBusinessWebsite } from "@/lib/site-auditor";

const auditSchema = z.object({
  websiteUrl: z.string().trim().max(300),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const bodyResult = await parseJsonBody(request, auditSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const audit = await auditBusinessWebsite(bodyResult.data.websiteUrl);
  const user = await getServerSessionUser();
  const { id } = await context.params;

  if (user && getAppPool()) {
    try {
      const lead = await applyAuditToLead(user.id, id, audit);
      return NextResponse.json({ audit, lead });
    } catch {
      return NextResponse.json({ audit, lead: null });
    }
  }

  return NextResponse.json({ audit, lead: null });
}
