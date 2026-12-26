import placeRows from "./places.json" with { type: "json" };
import { metros, toPlace, type Place, type PlaceRow } from "./places.ts";

// Runs on the server, so the full list is never sent to phones.

const plain = (s: string) =>
  s.toLowerCase().replace(/gurugram/g, "gurgaon").replace(/\b(?:sec|sector)[ .-]*(\d)/g, "sector $1").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const joined = (s: string) => s.replace(/ /g, "");

const rows = placeRows as unknown as PlaceRow[];
const all = [...metros.map((place) => ({ place, weight: 5 })), ...rows.map((r) => ({ place: toPlace(r), weight: r[5] }))].map((x) => {
  const name = plain(x.place.name);
  return { ...x, name, words: `${name} ${plain(x.place.city)}${x.place.kind === "metro" ? " metro station" : ""}`.split(" ") };
});

/** True when the words differ by at most one letter: added, missing, changed or swapped. */
function close(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

function wordScore(typed: string, words: string[]): number {
  if (words.includes(typed)) return 3;
  if (words.some((w) => w.startsWith(typed))) return 2;
  if (typed.length >= 4 && !/\d/.test(typed) && words.some((w) => close(typed, w) || close(typed, w.slice(0, typed.length)))) return 1;
  return 0;
}

/** Best matches first. Small spelling mistakes are fine. */
export function searchPlaces(text: string, only?: Place["kind"], limit = 8): Place[] {
  const query = plain(text.slice(0, 80));
  if (query.length < 2) return [];
  const typed = query.split(" ");
  const list = only ? all.filter((x) => x.place.kind === only) : all;

  const find = (allowedMisses: number) =>
    list.flatMap((x) => {
      const scores = typed.map((t) => wordScore(t, x.words));
      const misses = scores.filter((s) => !s).length;
      const together = joined(x.name).includes(joined(query));
      if (misses > allowedMisses && !together) return [];
      const score =
        scores.reduce((a, b) => a + b, 0) + (x.name === query || x.words.join(" ") === query ? 6 : 0) + (x.name.startsWith(query) || together ? 3 : 0) +
        (x.place.kind === "work" ? 0 : 1.5) + x.weight * 0.3 - x.name.length * 0.03;
      return [{ place: x.place, score }];
    });

  const exact = find(0);
  const found = exact.length || typed.length < 2 ? exact : find(1);
  return found.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.place);
}
