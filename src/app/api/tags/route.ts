import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, requireSessionUser } from "@/lib/api/http";
import { createTagForOwner, deleteTagForOwner } from "@/lib/repository";

const createTagSchema = z.object({
  name: z.string().trim().min(2).max(32),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#c2410c"),
});

export async function POST(request: Request) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const bodyResult = await parseJsonBody(request, createTagSchema);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    const tag = await createTagForOwner(
      authResult.user.id,
      bodyResult.data.name,
      bodyResult.data.color,
    );
    return NextResponse.json({ tag });
  } catch {
    return NextResponse.json({ error: "Failed to create tag" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const authResult = await requireSessionUser();
  if (!authResult.ok) return authResult.response;

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Tag id required" }, { status: 400 });
  }

  try {
    const deleted = await deleteTagForOwner(authResult.user.id, id);
    if (!deleted) return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete tag" }, { status: 500 });
  }
}
