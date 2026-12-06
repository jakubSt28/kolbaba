/** A place offered while the Place field of an event is filled in. */
export interface PlaceSuggestion {
  /** "Café Louvre", or the street and number for an address. */
  name: string;
  /** The rest of the address: "Národní 22, 110 00 Praha". */
  address: string;
}

/** The text that goes into the event: the place's name, then its address. */
export function placeText(p: PlaceSuggestion): string {
  if (!p.address) return p.name;
  // An address on its own ("Main Street 12") is already the start of its line.
  return p.address.startsWith(p.name) ? p.address : `${p.name}, ${p.address}`;
}

/** A place that's really a link (a call, a page): opened as it is, not looked up on a map. */
export const isLink = (location: string) => /^https?:\/\/\S+$/i.test(location.trim());

/** The place found on Google Maps, which opens its app on a phone. */
export const mapsUrl = (location: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.trim())}`;

/** What the prototype offers without a server. */
export const MOCK_PLACES: PlaceSuggestion[] = [
  { name: "Café Louvre", address: "Národní 22, 110 00 Praha" },
  { name: "Kavárna Slavia", address: "Smetanovo nábřeží 2, 110 00 Praha" },
  { name: "Václavské náměstí 12", address: "110 00 Praha" },
  { name: "Brno", address: "Jihomoravský kraj, Česko" },
  { name: "Brno hlavní nádraží", address: "Nádražní 1, 602 00 Brno" },
  { name: "Example Office", address: "1 Example Street, London" },
];
