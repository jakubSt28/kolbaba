import "server-only";
import type { Locale } from "@/lib/i18n";
import type { PlaceSuggestion } from "@/lib/calendar/places";
import { env } from "./env";
import { logError } from "./log";

/** Where the person roughly is, so places nearby come first. */
export interface Near {
  lat: number;
  lon: number;
}

const LIMIT = 5;
const TIMEOUT_MS = 4000;

/**
 * Places and addresses for what's being typed in an event's Place field: Google Maps when the server
 * has a key for it, otherwise Photon (OpenStreetMap). Only the typed text and a rough area are sent.
 * A search that fails gives nothing back: the typed text is still a fine place on its own.
 */
export async function findPlaces(query: string, { locale, near }: { locale: Locale; near?: Near }): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const key = env.googleMapsKey;
    return key ? await fromGoogle(q, key, locale, near) : await fromPhoton(q, locale, near);
  } catch (err) {
    logError("[places]", err);
    return [];
  }
}

function unique(places: PlaceSuggestion[]): PlaceSuggestion[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    const key = `${p.name}|${p.address}`.toLowerCase();
    if (!p.name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ── Google Places API (New): Autocomplete ─────────────────────────────────────

interface GoogleAutocomplete {
  suggestions?: { placePrediction?: { structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } }; text?: { text?: string } } }[];
}

async function fromGoogle(q: string, key: string, locale: Locale, near?: Near): Promise<PlaceSuggestion[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({
      input: q,
      languageCode: locale,
      ...(near && { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lon }, radius: 50_000 } } }),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as GoogleAutocomplete;
  return unique(
    (data.suggestions ?? []).flatMap(({ placePrediction: p }) => {
      if (!p) return [];
      const name = p.structuredFormat?.mainText?.text ?? p.text?.text ?? "";
      return [{ name, address: p.structuredFormat?.secondaryText?.text ?? "" }];
    }),
  ).slice(0, LIMIT);
}

// ── Photon (photon.komoot.io): OpenStreetMap, free, made for search as you type ──────

interface PhotonFeature {
  properties: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    postcode?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    type?: string;
  };
}

/** One Photon result as a name and an address line ("Všehrdova 449/14, 118 00 Praha"). */
/**
 * A Czech house has two numbers, which OpenStreetMap often keeps as "1987 22"; people write them
 * "1987/22".
 */
const houseNumber = (n?: string) => n?.replace(/^(\d+)\s+(\d+[a-zA-Z]?)$/, "$1/$2");

export function photonPlace({ properties: p }: PhotonFeature): PlaceSuggestion {
  const street = p.street ? [p.street, houseNumber(p.housenumber)].filter(Boolean).join(" ") : "";
  const town = p.city ?? p.district ?? p.county;
  const area = [p.postcode, town].filter(Boolean).join(" ");
  if (!p.name) {
    // A house number: the street and number are its name.
    return { name: street || area, address: (street ? [area, p.country] : [p.state, p.country]).filter(Boolean).join(", ") };
  }
  // A town or a region: where it lies is enough.
  if (p.type === "city" || p.type === "county" || p.type === "state" || p.type === "country") {
    return { name: p.name, address: [p.state !== p.name && p.state, p.country !== p.name && p.country].filter(Boolean).join(", ") };
  }
  const address = [street, area].filter(Boolean).join(", ");
  return { name: p.name, address: address || [p.state, p.country].filter(Boolean).join(", ") };
}

async function fromPhoton(q: string, locale: Locale, near?: Near): Promise<PlaceSuggestion[]> {
  const params = new URLSearchParams({ q, limit: String(LIMIT + 3) });
  // Photon knows only a few languages; otherwise names come as they are written locally, which suits Czech.
  if (locale === "en") params.set("lang", "en");
  if (near) {
    params.set("lat", near.lat.toFixed(2));
    params.set("lon", near.lon.toFixed(2));
  }
  const res = await fetch(`https://photon.komoot.io/api/?${params}`, {
    headers: { "User-Agent": "Kolbaba (calendar place suggestions)" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  return unique(oncePerPlace(data.features ?? []).map(photonPlace)).slice(0, LIMIT);
}

/**
 * A Czech house can come twice, under its conscription number ("Malá Strana 449") and under its street
 * number ("Všehrdova 449/14"): one is enough, and the street one is what people know.
 */
function oncePerPlace(features: PhotonFeature[]): PhotonFeature[] {
  const best = new Map<string, PhotonFeature>();
  const score = (f: PhotonFeature) => (houseNumber(f.properties.housenumber)?.includes("/") ? 2 : 0) + (f.properties.street ? 1 : 0);
  const keyOf = (f: PhotonFeature, i: number) => (f.properties.osm_id ? `${f.properties.osm_type}${f.properties.osm_id}` : String(i));
  features.forEach((f, i) => {
    const key = keyOf(f, i);
    const seen = best.get(key);
    if (!seen || score(f) > score(seen)) best.set(key, f);
  });
  // In Photon's order, which is the best match first.
  return features.filter((f, i) => best.get(keyOf(f, i)) === f);
}
