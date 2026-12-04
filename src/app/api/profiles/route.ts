import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { AppLanguage } from "@/features/voice/types";
import { repository } from "@/server/storage/json-repository";

export const runtime = "nodejs";

export async function GET() {
  const profiles = await repository.listUsers();
  return NextResponse.json({ profiles });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      preferredLanguage?: AppLanguage;
    };
    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ error: "Profile name is required." }, { status: 400 });
    }
    const id = body.id?.trim() || `profile-${randomUUID().slice(0, 6)}`;
    const profile = await repository.upsertUser({
      id,
      name,
      preferredLanguage: body.preferredLanguage ?? "hinglish",
      authProvider: "demo",
    });
    const profiles = await repository.listUsers();
    return NextResponse.json({ profile, profiles }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid profile request." }, { status: 400 });
  }
}
