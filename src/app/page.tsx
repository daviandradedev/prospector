import { ProspectorWorkspace } from "@/components/prospector-workspace";
import { getServerSessionUser } from "@/lib/api/auth";
import { hasGooglePlacesApiKey } from "@/lib/api/http";
import { getAppPool } from "@/lib/db";
import { createDemoWorkspaceData } from "@/lib/demo-data";
import { listWorkspaceForOwner } from "@/lib/repository";
import type { WorkspacePayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getServerSessionUser();
  const hasKey = hasGooglePlacesApiKey();

  let initialData: WorkspacePayload;

  if (user && getAppPool()) {
    try {
      const data = await listWorkspaceForOwner(user.id);
      initialData = {
        mode: "cloud",
        userEmail: user.email,
        hasGooglePlacesKey: hasKey,
        leads: data.leads,
        tags: data.tags,
      };
    } catch {
      const demo = createDemoWorkspaceData();
      initialData = {
        mode: "visitor",
        userEmail: user.email,
        hasGooglePlacesKey: hasKey,
        leads: demo.leads,
        tags: demo.tags,
      };
    }
  } else {
    const demo = createDemoWorkspaceData();
    initialData = {
      mode: "visitor",
      userEmail: user?.email ?? null,
      hasGooglePlacesKey: hasKey,
      leads: demo.leads,
      tags: demo.tags,
    };
  }

  return <ProspectorWorkspace initialData={initialData} />;
}
