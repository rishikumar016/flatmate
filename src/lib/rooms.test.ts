import assert from "node:assert/strict";
import { test } from "node:test";
import { metros, samePlace, type Place } from "./places.ts";
import { searchPlaces } from "./place-search.ts";
import { emptyFilters, freeText, nearestMetro, roomKm, rupees, searchRooms, share } from "./rooms.ts";
import { sampleRooms } from "./sample-rooms.ts";

const men = sampleRooms.filter((r) => r.section === "men");

const office = searchPlaces("Unitech Cyber Park")[0];
const names = (q: string, only?: Place["kind"]) => searchPlaces(q, only).map((p) => `${p.name}, ${p.city}`);

test("share splits rent and bills between people", () => {
  assert.equal(share(men[0]), 14000);
  assert.equal(share({ rent: 10000, bills: { electricity: 0, help: 0, wifi: 0, other: 0 }, people: 3 }), 3333);
  assert.equal(rupees(114000), "₹1,14,000");
});

test("search finds areas, offices and metro stations across Delhi NCR", () => {
  assert.deepEqual([office.name, office.kind, office.city], ["Unitech Cyber Park", "work", "Gurgaon"]);
  for (const [typed, first] of [
    ["laxmi", "Laxmi Nagar, Delhi"], ["hauz khas", "Hauz Khas, Delhi"], ["indirapuram", "Indirapuram, Ghaziabad"],
    ["sector 62 noida", "Sector 62, Noida"], ["sec-62 noida", "Sector 62, Noida"], ["sector39 gurugram", "Sector 39, Gurgaon"],
    ["dwarka sector 10", "Dwarka Sector 10, Delhi"], ["dlf cyber city", "DLF Cyber City, Gurgaon"], ["cybercity", "Cyber City, Gurgaon"],
    ["MILLENNIUM city", "Millennium City Centre Gurugram, Gurgaon"],
  ])
    assert.equal(names(typed)[0], first, typed);
});

test("search forgives small mistakes and refuses nonsense", () => {
  assert.ok(names("laxmi nagr").includes("Laxmi Nagar, Delhi"));
  assert.ok(names("indrapuram").includes("Indirapuram, Ghaziabad"));
  assert.ok(names("unity cyber park").includes("Unitech Cyber Park, Gurgaon"));
  for (const typed of ["", " ", "a", "%%%", "zzqqxx", "9876543210", "x".repeat(5000)]) assert.deepEqual(names(typed), [], typed.slice(0, 20));
});

test("an area search never offers a building or a station", () => {
  for (const typed of ["cyber", "sector", "nagar", "hospital", "tower", "apartment"])
    assert.ok(searchPlaces(typed, "area", 100).every((p) => p.kind === "area" && !/apartment|tower|society|house/i.test(p.name)), typed);
});

test("every place fits the database rules", () => {
  for (const p of [..."abcdefghijklmnopqrstuvwxyz"].flatMap((c) => [..."aeiouhrst"].flatMap((d) => searchPlaces(c + d, undefined, 5000)))) {
    assert.ok(p.name.length >= 2 && p.name.length <= 60 && !/\d{6,}/.test(p.name), p.name);
    assert.match(p.city, /^[A-Za-z ]{2,30}$/, p.name);
    assert.ok(p.lat > 28 && p.lat < 29 && p.lng > 76.7 && p.lng < 77.8, p.name);
  }
});

test("distances are rounded and sensible", () => {
  assert.equal(roomKm(men[0].area, office), 0.5);
  const rohini = searchPlaces("rohini", "area")[0];
  assert.ok(roomKm(rohini, office) > 25 && roomKm(rohini, office) < 40);
  assert.equal(nearestMetro(men[0].area).metro.city, "Gurgaon");
  assert.equal(nearestMetro(searchPlaces("karol bagh", "area")[0]).metro.name, "Karol Bagh");
  assert.ok(metros.length > 250);
  assert.equal(samePlace(searchPlaces("laxmi nagar", "area")[0], searchPlaces("laxmi nagar", "metro")[0]), false);
});

test("dates read naturally", () => {
  assert.equal(freeText("2027-01-05", "2026-12-26"), "from 5 January");
  assert.equal(freeText("2027-01-05", "2027-01-05"), "available now");
  assert.equal(freeText("", "2026-12-26"), "date not set");
});

test("search filters and sorts nearest first", () => {
  const f = { ...emptyFilters, place: office };
  const all = searchRooms(men, f);
  assert.equal(all.length, 6);
  assert.deepEqual(all.map((x) => x.km ?? NaN), [...all.map((x) => x.km ?? NaN)].sort((a, b) => a - b));
  assert.ok(searchRooms(men, { ...f, maxShare: 11000 }).every((x) => share(x.room) <= 11000));
  assert.ok(searchRooms(men, { ...f, kinds: ["PG"], prefs: ["Vegetarian"] }).every((x) => x.room.kind === "PG"));
  assert.ok(searchRooms(men, { ...f, moveBy: "2027-01-05" }).every((x) => x.room.freeFrom <= "2027-01-05"));
  assert.equal(searchRooms(men, { ...f, urgent: true }).length, 2);
  assert.equal(searchRooms([{ ...men[0], filled: true }], f).length, 0);
});
