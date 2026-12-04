import { NextResponse } from "next/server";
import type { AppLanguage } from "@/features/voice/types";
import { getOrderStatus } from "@/server/agent/agent-service";
import { repository } from "@/server/storage/json-repository";

export const runtime = "nodejs";

function parseLanguage(value: unknown): AppLanguage {
  if (value === "hi" || value === "hinglish") {
    return value;
  }
  return "en";
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let reason: string | undefined;
  let language: AppLanguage = "hinglish";

  try {
    const body = (await request.json()) as { reason?: string; language?: AppLanguage };
    if (typeof body?.reason === "string") {
      reason = body.reason;
    }
    language = parseLanguage(body?.language);
  } catch {
    // Allow empty POST body.
  }

  const cancelled = await repository.cancelOrder(id, reason);
  if (!cancelled) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const snapshot = await getOrderStatus(id, language);
  return NextResponse.json(snapshot ?? { order: cancelled, events: [] });
}
