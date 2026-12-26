import assert from "node:assert/strict";
import { test } from "node:test";
import { searchPlaces } from "./place-search.ts";
import { emptyFilters, searchRooms } from "./rooms.ts";
import { sampleRooms } from "./sample-rooms.ts";
import { emptySearch, readSearch, writeSearch, type Search } from "./search-url.ts";

const read = (query: string) => readSearch(new URLSearchParams(query));

test("every filter survives the trip through the address", () => {
  const full: Search = {
    place: searchPlaces("laxmi nagar", "metro")[0], maxShare: 12000, moveBy: "2027-01-05", km: 5,
    kinds: ["Flat", "PG"], roomKinds: ["Shared"], prefs: ["No smoking", "No alcohol"], urgent: true, saved: true,
  };
  assert.deepEqual(read(writeSearch(full)), full);
  assert.deepEqual(read(writeSearch({ ...emptySearch, place: null })), { ...emptySearch, place: null });
  for (const typed of ["sector 62 noida", "cyber", "nagar", "metro"])
    for (const place of searchPlaces(typed, undefined, 200)) assert.deepEqual(read(writeSearch({ ...emptySearch, place })).place, place);
});

test("an untouched search has a plain address", () => {
  assert.equal(writeSearch(emptySearch), "");
  assert.deepEqual(read(""), emptySearch);
});

test("nonsense in the address is ignored", () => {
  for (const query of [
    "budget=abc&km=999&move=tomorrow&home=Castle&room=&life=Loud&urgent=yes&saved=true",
    "budget=-5&km=0&move=2027-13-45", "km=2.5", "near=Laxmi+Nagar", "near=X&city=Delhi&type=area&at=1", "near=X&city=Delhi&type=pub&at=28.6,77.2", "near=X&city=Delhi&type=area&at=,",
  ])
    assert.deepEqual(read(query), emptySearch, query);
});

test("without a place, rooms from everywhere match and no distance is made up", () => {
  const all = searchRooms(sampleRooms, { ...emptyFilters, km: 1, place: null });
  assert.equal(all.length, sampleRooms.filter((r) => !r.filled).length);
  assert.ok(all.every((r) => r.km === null));
  assert.ok(searchRooms(sampleRooms, { ...emptyFilters, kinds: ["PG"], place: null }).every((r) => r.room.kind === "PG"));
});
