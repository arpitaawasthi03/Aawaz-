import { NextResponse } from "next/server";
import { repository } from "@/server/storage/json-repository";
import type { SaathiGoUserState } from "@/types/agent";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get("userId")?.trim() || "demo-user";
  const state = await repository.getSaathiGoState(userId);
  return NextResponse.json({ state });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      userId?: string;
      profile?: SaathiGoUserState["profile"];
      places?: SaathiGoUserState["places"];
      methods?: SaathiGoUserState["methods"];
      favorites?: string[];
    };
    const userId = body.userId?.trim() || "demo-user";
    const state = await repository.saveSaathiGoState(userId, {
      profile: body.profile,
      places: body.places,
      methods: body.methods,
      favorites: body.favorites,
    });
    return NextResponse.json({ state });
  } catch {
    return NextResponse.json(
      { error: "Invalid SaathiGo state payload." },
      { status: 400 },
    );
  }
}
