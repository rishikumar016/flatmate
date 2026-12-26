import metroRows from "./metros.json" with { type: "json" };

// Places come from OpenStreetMap (© OpenStreetMap contributors, credit is required).
// scripts/update-places.mjs rebuilds the lists.

export type Area = { name: string; city: string; lat: number; lng: number };
export type Place = Area & { kind: "metro" | "area" | "work" };
/** One line of metros.json or places.json. The last number is how well known the place is. */
export type PlaceRow = [name: string, city: string, kind: Place["kind"], lat: number, lng: number, weight: number];

export const toPlace = ([name, city, kind, lat, lng]: PlaceRow): Place => ({ name, city, kind, lat, lng });
export const metros = (metroRows as unknown as PlaceRow[]).map(toPlace);

export const placeLabel = (p: Pick<Place, "name" | "kind">) => (p.kind === "metro" ? `${p.name} metro` : p.name);
export const areaLabel = (a: Pick<Area, "name" | "city">) => (a.name === a.city ? a.name : `${a.name}, ${a.city}`);
type MaybePlace = Area & { kind?: Place["kind"] };
/** An area and a metro station often share a name, so the kind counts too. */
export const samePlace = (a: MaybePlace, b: MaybePlace) =>
  a.name === b.name && a.city === b.city && (a.kind ?? "area") === (b.kind ?? "area");

/** Used only if someone's own place is missing. */
export const defaultPlace: Place = { name: "Rajiv Chowk", city: "Delhi", kind: "metro", lat: 28.6328, lng: 77.2195 };
