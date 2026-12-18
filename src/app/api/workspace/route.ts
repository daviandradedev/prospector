import { NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/api/auth";
import { hasGooglePlacesApiKey } from "@/lib/api/http";
import { getAppPool } from "@/lib/db";
import { createDemoWorkspaceData } from "@/lib/demo-data";
import { listWorkspaceForOwner } from "@/lib/repository";
import type { WorkspacePayload } from "@/lib/types";

export async function GET() {
  const user = await getServerSessionUser();
  const hasKey = hasGooglePlacesApiKey();

  if (!user || !getAppPool()) {
    const demo = createDemoWorkspaceData();
    const payload: WorkspacePayload = {
      mode: "visitor",
      userEmail: user?.email ?? null,
      hasGooglePlacesKey: hasKey,
      leads: demo.leads,
      tags: demo.tags,
    };
    return NextResponse.json(payload);
  }

  try {
    const data = await listWorkspaceForOwner(user.id);
    const payload: WorkspacePayload = {
      mode: "cloud",
      userEmail: user.email,
      hasGooglePlacesKey: hasKey,
      leads: data.leads,
      tags: data.tags,
    };
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json({ error: "Failed to load workspace" }, { status: 500 });
  }
}
