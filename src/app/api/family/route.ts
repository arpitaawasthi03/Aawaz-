import { NextResponse } from "next/server";
import { repository } from "@/server/storage/json-repository";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function GET() {
  const userId = "demo-user";
  const [familyContact, notifications] = await Promise.all([
    repository.getFamilyContact(userId),
    repository.listNotifications(userId),
  ]);
  return NextResponse.json({ familyContact, notifications });
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Please send valid family settings." },
        { status: 400 },
      );
    }

    const patch: {
      name?: string;
      relation?: string;
      phone?: string;
      spendingLimitInr?: number;
    } = {};

    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim().slice(0, 80);
    }
    if (typeof body.relation === "string" && body.relation.trim()) {
      patch.relation = body.relation.trim().slice(0, 40);
    }
    if (typeof body.phone === "string" && body.phone.trim()) {
      patch.phone = body.phone.trim().slice(0, 30);
    }
    if (
      typeof body.spendingLimitInr === "number" &&
      Number.isFinite(body.spendingLimitInr) &&
      body.spendingLimitInr >= 0 &&
      body.spendingLimitInr <= 100000
    ) {
      patch.spendingLimitInr = Math.round(body.spendingLimitInr);
    }

    const userId = "demo-user";
    const familyContact = await repository.updateFamilyContact(userId, patch);
    const notifications = await repository.listNotifications(userId);
    return NextResponse.json({ familyContact, notifications });
  } catch {
    return NextResponse.json(
      { error: "Could not save family settings." },
      { status: 500 },
    );
  }
}
