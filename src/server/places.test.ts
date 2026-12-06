import { afterEach, describe, expect, it, vi } from "vitest";
import { isLink, mapsUrl, placeText } from "@/lib/calendar/places";
import { findPlaces, photonPlace } from "./places";

vi.mock("server-only", () => ({}));

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("place text", () => {
  it("puts the name before the address, once", () => {
    expect(placeText({ name: "Café Example", address: "Example Street 4, 110 00 Praha" })).toBe("Café Example, Example Street 4, 110 00 Praha");
    expect(placeText({ name: "Example Street 4", address: "Example Street 4, Praha" })).toBe("Example Street 4, Praha");
    expect(placeText({ name: "Brno", address: "" })).toBe("Brno");
  });

  it("opens a link as it is and anything else on a map", () => {
    expect(isLink("https://meet.example.com/abc")).toBe(true);
    expect(isLink("Room 4, https://meet.example.com/abc")).toBe(false);
    expect(mapsUrl("Národní 22, Praha")).toBe("https://www.google.com/maps/search/?api=1&query=N%C3%A1rodn%C3%AD%2022%2C%20Praha");
  });
});

describe("Photon results", () => {
  it("names a café with its street, number and town", () => {
    const p = photonPlace({ properties: { name: "Café Example", street: "Example Street", housenumber: "449/14", postcode: "118 00", city: "Praha", country: "Česko", type: "house" } });
    expect(p).toEqual({ name: "Café Example", address: "Example Street 449/14, 118 00 Praha" });
  });

  it("makes the street and number the name of a bare address", () => {
    const p = photonPlace({ properties: { street: "Example Street", housenumber: "12", postcode: "110 00", city: "Praha", country: "Česko", type: "house" } });
    expect(p).toEqual({ name: "Example Street 12", address: "110 00 Praha, Česko" });
  });

  it("writes a Czech house's two numbers with a slash", () => {
    const p = photonPlace({ properties: { street: "Example Street", housenumber: "1987 22", postcode: "110 00", city: "Praha", country: "Česko", type: "house" } });
    expect(p.name).toBe("Example Street 1987/22");
  });

  it("places a town in its region", () => {
    const p = photonPlace({ properties: { name: "Brno", state: "Jihomoravský kraj", country: "Česko", type: "city" } });
    expect(p).toEqual({ name: "Brno", address: "Jihomoravský kraj, Česko" });
  });
});

describe("findPlaces", () => {
  it("asks Photon without a Google key, near the person, and drops repeats", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    const cafe = { properties: { name: "Café Example", street: "Example Street", housenumber: "1", city: "Praha", type: "house" } };
    const fetch = vi.fn<(url: string) => Promise<Response>>(async () => json({ features: [cafe, cafe] }));
    vi.stubGlobal("fetch", fetch);
    const places = await findPlaces("cafe example", { locale: "cs", near: { lat: 50.0812, lon: 14.4281 } });
    expect(places).toEqual([{ name: "Café Example", address: "Example Street 1, Praha" }]);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.origin).toBe("https://photon.komoot.io");
    expect(url.searchParams.get("q")).toBe("cafe example");
    expect(url.searchParams.get("lat")).toBe("50.08");
    // Photon has no Czech: local names instead.
    expect(url.searchParams.has("lang")).toBe(false);
  });

  it("keeps a house once, under its street number", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    const house = { osm_type: "N", osm_id: 7, name: "Café Example", postcode: "118 00", city: "Praha", type: "house" };
    const byPlace = { properties: { ...house, street: "Malá Strana", housenumber: "449" } };
    const byStreet = { properties: { ...house, street: "Example Street", housenumber: "449/14" } };
    vi.stubGlobal("fetch", vi.fn(async () => json({ features: [byPlace, byStreet] })));
    expect(await findPlaces("cafe example", { locale: "cs" })).toEqual([{ name: "Café Example", address: "Example Street 449/14, 118 00 Praha" }]);
  });

  it("asks Google Places with a key, in the person's language", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
      json({
        suggestions: [
          { placePrediction: { structuredFormat: { mainText: { text: "Example Bistro" }, secondaryText: { text: "Example Road 5, London, UK" } } } },
          { queryPrediction: { text: { text: "bistros near me" } } },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await findPlaces("example bis", { locale: "en" })).toEqual([{ name: "Example Bistro", address: "Example Road 5, London, UK" }]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("test-key");
    expect(JSON.parse(String(init?.body))).toEqual({ input: "example bis", languageCode: "en" });
  });

  it("gives nothing back when the search fails or the text is too short", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    const fetch = vi.fn(async () => json({ message: "busy" }, 503));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await findPlaces("cafe example", { locale: "en" })).toEqual([]);
    expect(await findPlaces("a", { locale: "en" })).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
