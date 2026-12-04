import { NextResponse } from "next/server";
import type { AppLanguage } from "@/features/voice/types";
import { getOrderStatus } from "@/server/agent/agent-service";
import { repository } from "@/server/storage/json-repository";

export const runtime = "nodejs";

function parseLanguage(value: string | null): AppLanguage {
  if (value === "hi" || value === "hinglish") {
    return value;
  }
  return "en";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const language = parseLanguage(new URL(request.url).searchParams.get("language"));
  const result = await getOrderStatus(id, language);
  if (!result) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  return NextResponse.json({
    order: result.order,
    events: result.events,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const deleted = await repository.deleteOrder(id);
  if (!deleted) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, order: deleted });
}
