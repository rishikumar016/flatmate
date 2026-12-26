import { z } from "zod";
import type { Place } from "./places.ts";
import { emptyFilters, type Filters } from "./rooms.ts";
import { placeSchema } from "./schemas.ts";

// The room search lives in the page address, so it survives a refresh and can be bookmarked or shared:
// /rooms?near=Laxmi+Nagar&city=Delhi&type=area&at=28.6305,77.2773&budget=12000&move=2027-01-05&home=PG

export const budgets = [8000, 10000, 12000, 15000, 20000, 30000];
export const homes = ["Flat", "PG"] as const;
export const roomKinds = ["Private", "Shared"] as const;
export const lifestyles = ["Vegetarian", "No smoking", "No alcohol"];
export const KM = { min: 1, max: 25 };

/** What someone chose. `place` is undefined until they touch it (their own place is used), and null once they clear it. */
export type Search = Omit<Filters, "place"> & { place: Place | null | undefined; saved: boolean };
export const emptySearch: Search = { ...emptyFilters, place: undefined, saved: false };

const pick = <T extends string>(options: readonly T[], found: string[]) => options.filter((o) => found.includes(o));

function readPlace(params: URLSearchParams): Search["place"] {
  const near = params.get("near");
  if (near === null) return undefined;
  if (near === "any") return null;
  const [lat, lng] = (params.get("at") ?? "").split(",").map((n) => (n ? Number(n) : NaN));
  const place = placeSchema.safeParse({ name: near, city: params.get("city"), kind: params.get("type"), lat, lng });
  return place.success ? place.data : undefined;
}

/** Anyone can edit an address, so whatever doesn't make sense is ignored. */
export function readSearch(params: URLSearchParams): Search {
  const budget = Number(params.get("budget"));
  const km = Number(params.get("km"));
  const move = z.iso.date().safeParse(params.get("move"));
  return {
    place: readPlace(params),
    maxShare: budgets.includes(budget) ? budget : null,
    moveBy: move.success ? move.data : "",
    km: Number.isInteger(km) && km >= KM.min && km <= KM.max ? km : emptySearch.km,
    kinds: pick(homes, params.getAll("home")),
    roomKinds: pick(roomKinds, params.getAll("room")),
    prefs: pick(lifestyles, params.getAll("life")),
    urgent: params.get("urgent") === "1",
    saved: params.get("saved") === "1",
  };
}

/** Only what differs from an untouched search, so a plain search keeps a plain address. */
export function writeSearch(s: Search) {
  const params = new URLSearchParams();
  if (s.place === null) params.set("near", "any");
  else if (s.place) {
    params.set("near", s.place.name);
    params.set("city", s.place.city);
    params.set("type", s.place.kind);
    params.set("at", `${s.place.lat},${s.place.lng}`);
  }
  if (s.maxShare !== null) params.set("budget", String(s.maxShare));
  if (s.moveBy) params.set("move", s.moveBy);
  if (s.km !== emptySearch.km) params.set("km", String(s.km));
  for (const v of s.kinds) params.append("home", v);
  for (const v of s.roomKinds) params.append("room", v);
  for (const v of s.prefs) params.append("life", v);
  if (s.urgent) params.set("urgent", "1");
  if (s.saved) params.set("saved", "1");
  return params.toString();
}
