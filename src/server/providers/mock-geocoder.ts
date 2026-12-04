import type { Coordinates } from "@/types/agent";

interface KnownPlace {
  canonical: string;
  aliases: string[];
  coordinates: Coordinates;
}

export type GeocodeResult =
  | { kind: "resolved"; canonical: string; coordinates: Coordinates }
  | { kind: "ambiguous"; candidates: string[] }
  | { kind: "unknown" };

const knownPlaces: KnownPlace[] = [
  {
    canonical: "MMM Hospital, Mahanagar, Lucknow",
    aliases: ["mmm hospital", "mmm mahanagar", "mmm hospital mahanagar", "एमएमएम अस्पताल"],
    coordinates: { latitude: 26.879, longitude: 80.955 },
  },
  {
    canonical: "MMM Marg, Hazratganj, Lucknow",
    aliases: [
      "mmm marg",
      "madan mohan malaviya marg",
      "एमएमएम मार्ग",
      "मदन मोहन मालवीय मार्ग",
    ],
    coordinates: { latitude: 26.849, longitude: 80.941 },
  },
  {
    canonical: "Hazratganj, Lucknow",
    aliases: ["hazratganj", "हजरतगंज", "हज़रतगंज"],
    coordinates: { latitude: 26.852, longitude: 80.946 },
  },
  {
    canonical: "Gomti Nagar, Lucknow",
    aliases: ["gomti nagar", "gomtinagar", "गोमती नगर"],
    coordinates: { latitude: 26.851, longitude: 81.008 },
  },
  {
    canonical: "Charbagh Railway Station, Lucknow",
    aliases: ["charbagh", "char bagh", "चारबाग"],
    coordinates: { latitude: 26.831, longitude: 80.921 },
  },
  {
    canonical: "Lucknow Airport",
    aliases: ["lucknow airport", "amausi airport", "चौधरी चरण सिंह एयरपोर्ट"],
    coordinates: { latitude: 26.761, longitude: 80.889 },
  },
  {
    canonical: "Indira Nagar, Lucknow",
    aliases: ["indira nagar", "इंदिरा नगर"],
    coordinates: { latitude: 26.873, longitude: 80.999 },
  },
  {
    canonical: "Mahanagar, Lucknow",
    aliases: ["mahanagar", "महानगर"],
    coordinates: { latitude: 26.885, longitude: 80.951 },
  },
  {
    canonical: "Aliganj, Lucknow",
    aliases: ["aliganj", "अलीगंज"],
    coordinates: { latitude: 26.894, longitude: 80.947 },
  },
  {
    canonical: "Badshahnagar Railway Station, Lucknow",
    aliases: ["badshahnagar", "badshah nagar", "बादशाहनगर"],
    coordinates: { latitude: 26.874, longitude: 80.946 },
  },
  {
    canonical: "Aminabad Market, Lucknow",
    aliases: ["aminabad", "अमीनाबाद"],
    coordinates: { latitude: 26.846, longitude: 80.927 },
  },
  {
    canonical: "Polytechnic Crossing, Lucknow",
    aliases: ["polytechnic", "पॉलिटेक्निक"],
    coordinates: { latitude: 26.867, longitude: 80.994 },
  },
  {
    canonical: "SGPGI Hospital, Lucknow",
    aliases: ["sgpgi", "pgi", "hospital", "अस्पताल"],
    coordinates: { latitude: 26.744, longitude: 80.935 },
  },
  {
    canonical: "Lulu Mall, Lucknow",
    aliases: ["lulu mall", "lulu", "लूलू मॉल"],
    coordinates: { latitude: 26.784, longitude: 80.985 },
  },
  {
    canonical: "Home, Indira Nagar, Lucknow",
    aliases: ["home", "ghar", "my home", "घर"],
    coordinates: { latitude: 26.873, longitude: 80.999 },
  },
  {
    canonical: "Office, Gomti Nagar, Lucknow",
    aliases: ["office", "my office", "ऑफिस", "दफ्तर"],
    coordinates: { latitude: 26.851, longitude: 81.008 },
  },
];

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("en-IN")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

export function isCurrentLocationPhrase(value: string): boolean {
  const query = normalize(value);
  return (
    [
      "here",
      "yahin",
      "yaha",
      "my location",
      "current location",
      "your current location",
      "यहाँ",
      "यहीं",
      "मेरी जगह",
    ].includes(query) ||
    /\b(?:use\s+)?(?:my\s+)?(?:current|live|present)\s+(?:gps\s+)?location\b|\buse\s+my\s+location\b|\bmy\s+gps\b|\bfrom\s+here\b|\byahin\s+se\b|\byahan\s+se\b|मेरी\s*(?:मौजूदा|लाइव|करंट)?\s*(?:लोकेशन|जगह)|अभी\s*की\s*लोकेशन/iu.test(
      value,
    )
  );
}

export class MockGeocoder {
  resolve(query: string, currentLocation: Coordinates | null): GeocodeResult {
    if (isCurrentLocationPhrase(query)) {
      if (!currentLocation) {
        return { kind: "unknown" };
      }
      return {
        kind: "resolved",
        canonical: "Your current location",
        coordinates: currentLocation,
      };
    }

    const normalizedQuery = normalize(query);
    if (normalizedQuery === "mmm" || normalizedQuery === "एमएमएम") {
      return {
        kind: "ambiguous",
        candidates: ["MMM Hospital, Mahanagar, Lucknow", "MMM Marg, Hazratganj, Lucknow"],
      };
    }

    const exactMatch = knownPlaces.find(
      (place) =>
        normalize(place.canonical) === normalizedQuery ||
        place.aliases.some((alias) => normalize(alias) === normalizedQuery),
    );
    if (exactMatch) {
      return {
        kind: "resolved",
        canonical: exactMatch.canonical,
        coordinates: exactMatch.coordinates,
      };
    }

    if (normalizedQuery === "station") {
      return {
        kind: "ambiguous",
        candidates: [
          "Charbagh Railway Station, Lucknow",
          "Badshahnagar Railway Station, Lucknow",
        ],
      };
    }

    const partialMatches = knownPlaces.filter((place) =>
      place.aliases.some(
        (alias) =>
          normalize(alias).includes(normalizedQuery) ||
          normalizedQuery.includes(normalize(alias)),
      ),
    );
    if (normalizedQuery.length > 2 && partialMatches.length === 1) {
      const place = partialMatches[0];
      if (place) {
        return {
          kind: "resolved",
          canonical: place.canonical,
          coordinates: place.coordinates,
        };
      }
    }
    if (normalizedQuery.length > 2 && partialMatches.length > 1) {
      return {
        kind: "ambiguous",
        candidates: partialMatches.slice(0, 3).map((place) => place.canonical),
      };
    }

    return { kind: "unknown" };
  }
}

export function calculateDistanceKm(pickup: Coordinates, drop: Coordinates): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const latitudeDelta = toRadians(drop.latitude - pickup.latitude);
  const longitudeDelta = toRadians(drop.longitude - pickup.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(pickup.latitude)) *
      Math.cos(toRadians(drop.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return Math.max(
    1,
    1.25 * earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
  );
}

export function coordinatesForKnownPlace(canonical: string): Coordinates | null {
  return knownPlaces.find((place) => place.canonical === canonical)?.coordinates ?? null;
}

const remoteGeocodeCache = new Map<string, GeocodeResult>();

export function resolveCoordinatesForPlace(
  placeName: string | undefined | null,
  fallback: Coordinates = { latitude: 26.8467, longitude: 80.9462 },
): Coordinates {
  if (!placeName) return fallback;
  const direct = coordinatesForKnownPlace(placeName);
  if (direct) return direct;
  const geocoded = new MockGeocoder().resolve(placeName, null);
  if (geocoded.kind === "resolved") return geocoded.coordinates;
  if (geocoded.kind === "ambiguous" && geocoded.candidates[0]) {
    return coordinatesForKnownPlace(geocoded.candidates[0]) ?? fallback;
  }
  return fallback;
}

/**
 * Resolves a location using fast local landmarks first, then falls back to
 * OpenStreetMap Nominatim when network access is available and enabled.
 */
export async function geocodeLocationAsync(rawQuery: string): Promise<GeocodeResult> {
  const local = new MockGeocoder().resolve(rawQuery, null);
  if (local.kind !== "unknown") {
    return local;
  }

  const trimmed = rawQuery.trim();
  if (!trimmed || process.env.AWAAZ_OFFLINE_GEOCODE === "true") {
    return local;
  }

  const cacheKey = trimmed.toLocaleLowerCase("en-IN");
  const cached = remoteGeocodeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "3");
    url.searchParams.set("countrycodes", "in");

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": process.env.NOMINATIM_USER_AGENT ?? "AwaazSaathiGo/1.0",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) {
      return { kind: "unknown" };
    }
    const items = (await response.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    if (!Array.isArray(items) || items.length === 0) {
      return { kind: "unknown" };
    }
    const first = items[0];
    const latitude = Number(first?.lat);
    const longitude = Number(first?.lon);
    if (
      !first?.display_name ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return { kind: "unknown" };
    }
    const shortName = first.display_name.split(",").slice(0, 3).join(",").trim();
    const resolved: GeocodeResult = {
      kind: "resolved",
      canonical: shortName,
      coordinates: { latitude, longitude },
    };
    remoteGeocodeCache.set(cacheKey, resolved);
    return resolved;
  } catch {
    return { kind: "unknown" };
  }
}

/**
 * Reverse-geocodes GPS coordinates into a human-friendly place label.
 */
export async function reverseGeocodeAsync(
  coordinates: Coordinates,
): Promise<{ canonical: string; coordinates: Coordinates }> {
  let nearest: { canonical: string; distanceKm: number } | null = null;
  for (const place of knownPlaces) {
    const dist = calculateDistanceKm(coordinates, place.coordinates);
    if (!nearest || dist < nearest.distanceKm) {
      nearest = { canonical: place.canonical, distanceKm: dist };
    }
  }
  if (nearest && nearest.distanceKm <= 2.2) {
    return { canonical: nearest.canonical, coordinates };
  }

  if (process.env.AWAAZ_OFFLINE_GEOCODE !== "true") {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("lat", String(coordinates.latitude));
      url.searchParams.set("lon", String(coordinates.longitude));
      url.searchParams.set("format", "jsonv2");
      const response = await fetch(url.toString(), {
        headers: {
          "User-Agent": process.env.NOMINATIM_USER_AGENT ?? "AwaazSaathiGo/1.0",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(4500),
      });
      if (response.ok) {
        const data = (await response.json()) as { display_name?: string };
        if (data.display_name) {
          const shortName = data.display_name.split(",").slice(0, 3).join(",").trim();
          return { canonical: shortName, coordinates };
        }
      }
    } catch {
      // Fall back to coordinate label offline.
    }
  }

  return {
    canonical: `Current GPS (${coordinates.latitude.toFixed(4)}, ${coordinates.longitude.toFixed(4)})`,
    coordinates,
  };
}
