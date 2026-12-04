import { NextResponse } from "next/server";
import type { Coordinates } from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";
import { repository } from "@/server/storage/json-repository";
import { callFamilyMessage } from "@/server/agent/questions";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLanguage(value: unknown): value is AppLanguage {
  return value === "hi" || value === "en" || value === "hinglish";
}

function parseCoordinates(value: unknown): Coordinates | null {
  if (!isRecord(value)) {
    return null;
  }
  const { latitude, longitude } = value;
  if (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
  ) {
    return { latitude, longitude };
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const language: AppLanguage =
      isRecord(body) && isLanguage(body.language) ? body.language : "en";
    const coords = isRecord(body) ? parseCoordinates(body.currentLocation) : null;

    const userId = "demo-user";
    const familyContact = await repository.getFamilyContact(userId);
    const location = coords ?? { latitude: 26.873, longitude: 80.999 };
    const notification = await repository.addNotification({
      userId,
      contactName: familyContact.name,
      contactPhone: familyContact.phone,
      type: "emergency_call",
      message: `Emergency call triggered. Shared location (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}) with ${familyContact.name} (${familyContact.phone}).`,
      location,
    });

    const assistantText = callFamilyMessage(
      language,
      familyContact.name,
      familyContact.phone,
    );
    return NextResponse.json({
      assistantText,
      familyContact,
      notification,
      location,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach family alert service." },
      { status: 500 },
    );
  }
}
