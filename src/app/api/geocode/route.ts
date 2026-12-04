import { NextResponse } from "next/server";
import {
  geocodeLocationAsync,
  reverseGeocodeAsync,
} from "@/server/providers/mock-geocoder";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q");
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");

  if (latRaw !== null && lonRaw !== null) {
    const latitude = Number(latRaw);
    const longitude = Number(lonRaw);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return NextResponse.json({ error: "Invalid GPS coordinates." }, { status: 400 });
    }
    const resolved = await reverseGeocodeAsync({ latitude, longitude });
    return NextResponse.json({
      kind: "resolved",
      canonical: resolved.canonical,
      coordinates: resolved.coordinates,
    });
  }

  if (!query || !query.trim()) {
    return NextResponse.json({ error: "Missing query parameter q." }, { status: 400 });
  }

  const result = await geocodeLocationAsync(query);
  return NextResponse.json(result);
}
