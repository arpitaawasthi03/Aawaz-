import { NextResponse } from "next/server";
import type { AgentAction, AgentRequest, Coordinates } from "@/types/agent";
import type { AppLanguage } from "@/features/voice/types";
import { processAgentTurn } from "@/server/agent/agent-service";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLanguage(value: unknown): value is AppLanguage {
  return value === "hi" || value === "en" || value === "hinglish";
}

function parseCoordinates(value: unknown): Coordinates | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const latitude = value.latitude;
  const longitude = value.longitude;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return undefined;
  }
  return { latitude, longitude };
}

function parseAction(value: unknown): AgentAction | undefined {
  if (!isRecord(value) || typeof value.type !== "string") {
    return undefined;
  }
  if (value.type === "select_option" && typeof value.optionId === "string") {
    return { type: "select_option", optionId: value.optionId };
  }
  if (value.type === "repeat_order") {
    return typeof value.orderId === "string"
      ? { type: "repeat_order", orderId: value.orderId }
      : { type: "repeat_order" };
  }
  if (
    value.type === "confirm_yes" ||
    value.type === "confirm_no" ||
    value.type === "family_approve" ||
    value.type === "family_reject" ||
    value.type === "share_location" ||
    value.type === "new_ride" ||
    value.type === "new_order"
  ) {
    return { type: value.type };
  }
  return undefined;
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (
      !isRecord(body) ||
      typeof body.sessionId !== "string" ||
      !/^[a-zA-Z0-9-]{8,100}$/u.test(body.sessionId) ||
      typeof body.text !== "string" ||
      body.text.trim().length === 0 ||
      body.text.length > 1200 ||
      !isLanguage(body.language)
    ) {
      return NextResponse.json(
        { error: "Please send a valid message and language." },
        { status: 400 },
      );
    }

    const agentRequest: AgentRequest = {
      sessionId: body.sessionId,
      userId: "demo-user",
      text: body.text.trim(),
      language: body.language,
      action: parseAction(body.action),
      currentLocation: parseCoordinates(body.currentLocation),
    };
    const response = await processAgentTurn(agentRequest);
    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      { error: "Awaaz could not process that message. Please try again." },
      { status: 500 },
    );
  }
}
