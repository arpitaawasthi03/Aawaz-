import { NextResponse } from "next/server";
import { getProviderCapabilities } from "@/server/providers/provider-registry";

export const runtime = "nodejs";

export async function GET() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const providerCapabilities = getProviderCapabilities();

  return NextResponse.json({
    ai: {
      engine: geminiConfigured
        ? "gemini"
        : anthropicConfigured
          ? "claude"
          : "local-companion",
      model: geminiConfigured
        ? process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"
        : anthropicConfigured
          ? process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5"
          : "awaaz-hinglish-companion",
      geminiConfigured,
      anthropicConfigured,
    },
    providers: providerCapabilities,
    geocoding: {
      onlineNominatimEnabled: process.env.AWAAZ_OFFLINE_GEOCODE !== "true",
      localLandmarksLoaded: true,
    },
    features: {
      interimVoiceCaptions: true,
      ttsBargeIn: true,
      sseLiveTracking: true,
      saathiGoBackendSync: true,
      pwaOfflineShell: true,
    },
  });
}
