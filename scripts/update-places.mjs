// Rebuilds src/lib/metros.json and src/lib/places.json from OpenStreetMap.
// Run: node scripts/update-places.mjs [folder for downloads]
// Files already in that folder are reused, so delete it to download fresh data.
// Data © OpenStreetMap contributors, Open Database License.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = process.argv[2] ?? join(tmpdir(), "nazdeek-osm");
mkdirSync(folder, { recursive: true });
const box = "(28.10,76.75,28.95,77.75)";

async function download(name, query, out = "out center tags;") {
  const file = join(folder, `${name}.json`);
  if (!existsSync(file)) {
    const answer = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "room-search-places" },
      body: `data=${encodeURIComponent(`[out:json][timeout:60];(${query});${out}`)}`,
    });
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    writeFileSync(file, await answer.text());
  }
  return JSON.parse(readFileSync(file, "utf8")).elements;
}

const metro = await download("metro", `nwr["railway"="station"]["station"="subway"]${box};nwr["railway"="station"]["subway"="yes"]${box};`);
const areas = await download("areas", `nwr["place"~"^(city|town|suburb|quarter|neighbourhood|village|hamlet|locality)$"]["name"]${box};wr["landuse"="residential"]["name"]${box};`);
const work = await download("work", `nwr["building"~"^(office|commercial)$"]["name"]${box};wr["landuse"="commercial"]["name"]${box};nwr["amenity"~"^(university|hospital|college)$"]["name"]${box};`);
const sectors = await download("sectors-all", `nwr["name"~"^(Noida )?Sec(tor)?[ -]*[0-9]+[A-Z]?(,? ?(Noida|Gurgaon|Gurugram|Faridabad))?$",i]${box};nwr["name"~"Sector[ -]*[0-9]+",i](28.42,77.29,28.64,77.50);nwr[~"^addr:(full|suburb|place|street|neighbourhood)$"~"Sector[ -]*[0-9]+",i](28.42,77.29,28.64,77.50);`);
const borders = await download("admin", `rel["boundary"="administrative"]["admin_level"~"^(4|5)$"]["name"]${box};`, "out geom;");

const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 97.7);
const point = (e) => ({ lat: e.lat ?? e.center.lat, lng: e.lon ?? e.center.lon });
const nearest = (list, p) => list.map((x) => ({ ...x, d: km(x, p) })).sort((a, b) => a.d - b.d)[0];

// Which city is it in?

const english = (t) => (t["name:en"] ?? t.name ?? "").replace(/\s+/g, " ").trim();
const shapes = borders.map((b) => ({
  name: english(b.tags), level: b.tags.admin_level,
  lines: b.members.filter((m) => m.type === "way" && m.geometry && m.role !== "inner").map((m) => m.geometry),
}));
const inside = ({ lines }, p) => {
  let odd = false;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      if (a && b && a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) odd = !odd;
    }
  return odd;
};
const rename = { "Jhajjar": "Bahadurgarh", "Khairthal-Tijara": "Bhiwadi" };
function cityOf(p, name) {
  if (shapes.some((s) => s.level === "4" && s.name === "Delhi" && inside(s, p))) return "Delhi";
  const district = shapes.find((s) => s.level === "5" && !/Delhi/.test(s.name) && inside(s, p))?.name;
  if (district !== "Gautam Buddha Nagar") return rename[district] ?? district;
  const west = p.lng > 77.41 && p.lat > 28.55;
  if (/^(Noida )?Sector \d/.test(name) && !west) return "Noida";
  return west || nearest([{ n: "Noida", lat: 28.55, lng: 77.36 }, { n: "Greater Noida", lat: 28.475, lng: 77.5 }], p).n === "Greater Noida" ? "Greater Noida" : "Noida";
}

// Some townships number their sectors from 1 again, so "Sector 7" alone could be three places in Delhi.
const townships = [
  ["Rohini", 28.725, 77.11], ["Dwarka", 28.585, 77.05], ["RK Puram", 28.565, 77.18], ["Bawana", 28.8, 77.05], ["Narela", 28.84, 77.095],
  ["Vasundhara", 28.662, 77.372], ["Vaishali", 28.645, 77.34], ["Raj Nagar", 28.685, 77.445], ["IMT Manesar", 28.365, 76.93],
].map(([n, lat, lng]) => ({ n, lat, lng }));

function tidy(raw) {
  let name = raw.replace(/\s*\(.*?\)/g, "").replace(/\bsec(tor)?s?\s*[-–.]?\s*(\d+)\s*-?\s*([a-z]?)\b/gi, (_, _s, n, l) => `Sector ${n}${l.toUpperCase()}`).replace(/,.*$/, "").trim();
  name = name.replace(/^(Dwarka|Rohini) (Sector .*?) \1$/, "$1 $2").replace(/^(Sector \d+[A-Z]?)[ -]+\1.*$/, "$1");
  if (name === name.toUpperCase() && name.length > 5) name = name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return name.replace(/\b(?!(of|and|the|in)\b)[a-z]/g, (c, _w, i) => (i && /['’]/.test(name[i - 1]) ? c : c.toUpperCase()));
}

const usable = (name) => /^[\x20-\x7e]+$/.test(name) && name.length >= 4 && name.length <= 60 && !/^[A-Z0-9 -]{1,4}$/.test(name) && /[a-z]{3}/i.test(name) && !/\d{6,}/.test(name);
// Rooms may show only an area, never a building or a housing society.
const building = /apartment|appartment|society|cghs|tower|height|residenc|\bflats?\b|\bblock\b|pocket|plot|\bhouse\b|kothi|villa\b|villas|hostel|quarters|mansion|condomin|\bgali\b|street|\broad\b|\bcamp\b|floors?\b|\bpg\b|school|temple|mandir|residential|welfare|residents/i;
const areaWord = /sector|phase|nagar|vihar|colony|enclave|puram\b|puri\b|bagh\b|extension|\blok\b|kunj|lines|garden|ganj|sarai|city|town/i;
const weight = { city: 6, town: 5, suburb: 4, quarter: 3, neighbourhood: 3, village: 2, locality: 2, hamlet: 1 };

/** Keeps the best entry when the same name appears twice close together. */
function unique(list, apart) {
  const kept = [];
  for (const x of list.sort((a, b) => b.w - a.w))
    if (!kept.some((k) => k.name.toLowerCase() === x.name.toLowerCase() && (km(k, x) < apart || k.city === x.city))) kept.push(x);
  return kept;
}

/** Gives township sectors their full name, such as "Rohini Sector 7". */
function fullName(raw, city, p) {
  const name = raw.replace(/^(Sector \d+[A-Z]?) (Dwarka|Rohini)$/, "$1");
  if (!/^Sector \d/.test(name) || !["Delhi", "Ghaziabad", "Gurgaon"].includes(city)) return name;
  const t = nearest(townships, p);
  const manesar = t.n === "IMT Manesar";
  return (city === "Gurgaon" ? manesar && t.d < 5 && Number(name.match(/\d+/)[0]) < 10 : !manesar && t.d < 6) ? `${t.n} ${name}` : name;
}

// Many sectors are mapped as industrial land, a park or only in addresses, so fill the gaps from those.
const exact = sectors.flatMap((e) => {
  const p = point(e);
  const name = tidy(english(e.tags).replace(/^Noida /, "").replace(/[ ,]+(Noida|Gurgaon|Gurugram|Faridabad)$/i, ""));
  const city = /^Sector \d+[A-Z]?$/.test(name) && cityOf(p, name);
  return city ? [{ name: fullName(name, city, p), city, kind: "area", ...p, w: e.tags.landuse ? 0 : -1 }] : [];
});
const mentions = {};
for (const e of [...sectors, ...metro]) {
  const p = point(e);
  const text = [e.tags.name, ...["full", "suburb", "place", "street", "neighbourhood"].map((k) => e.tags[`addr:${k}`])].join(" ");
  const found = new Set([...text.matchAll(/sector[ -]*(\d+)\b/gi)].map((m) => `Sector ${Number(m[1])}`));
  if (found.size === 1 && cityOf(p, "Sector 1") === "Noida") (mentions[[...found][0]] ??= []).push(p);
}
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
const guessed = Object.entries(mentions).flatMap(([name, points]) => {
  const p = { lat: middle(points.map((x) => x.lat)), lng: middle(points.map((x) => x.lng)) };
  // Skip a sector when its addresses don't agree on where it is.
  return Number(name.slice(7)) <= 168 && points.filter((x) => km(x, p) < 1.2).length > points.length / 2 ? [{ name, city: "Noida", kind: "area", ...p, w: -2 }] : [];
});

// Well-known names that OpenStreetMap has only as part of other names.
const added = [
  { name: "Indirapuram", city: "Ghaziabad", kind: "area", lat: 28.637, lng: 77.37, w: 4 },
  { name: "Greater Noida West", city: "Greater Noida", kind: "area", lat: 28.6, lng: 77.43, w: 4 },
  { name: "Udyog Vihar", city: "Gurgaon", kind: "area", lat: 28.502, lng: 77.082, w: 4 },
  { name: "Cyber Hub", city: "Gurgaon", kind: "work", lat: 28.495, lng: 77.089, w: 4 },
];

const areaList = unique([...added.filter((x) => x.kind === "area"), ...exact, ...guessed, ...areas.flatMap((e) => {
  const p = point(e);
  let name = tidy(english(e.tags));
  if (!usable(name) || building.test(name)) return [];
  const w = weight[e.tags.place] ?? 0;
  if (!w && !areaWord.test(name)) return [];
  const city = cityOf(p, name);
  if (!city) return [];
  name = fullName(name, city, p);
  return [{ name, city, kind: "area", ...p, w }];
})], 2);

const metroList = unique(metro.flatMap((e) => {
  const t = e.tags;
  if (t.railway !== "station" || /RapidX|Meerut/.test(t.network ?? "")) return [];
  const p = point(e);
  const name = english(t).replace(/\s*\(.*?\)/g, "").replace(/\s*(metro)?\s*station$/i, "").replace(/\s+(metro|RMRG)$/i, "").replace("–", "-").replace("53/54", "53-54").replace(/^M G /, "MG ").trim();
  if (!/^[\x20-\x7e]{3,}$/.test(name) || name === "Depot") return [];
  return [{ name, city: cityOf(p, name) ?? "", kind: "metro", ...p, w: 5 }];
}), 1);

const noise = /salon|beauty|cafe|restaurant|hotel|\batm\b|cinema|service road|department of|\bshop\b|dental|store\b|sweets|parking|toilet|police/i;
const workList = unique([...added.filter((x) => x.kind === "work"), ...work.flatMap((e) => {
  const t = e.tags;
  const p = point(e);
  let name = english(t).replace(/,.*$/, "").trim();
  if (/ /.test(name) && name === name.toUpperCase()) name = name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const small = t.amenity === "hospital" && !/hospital|institute|medical|aiims/i.test(name);
  if (!usable(name) || noise.test(name) || small || /^sector \d+[a-z]?$/i.test(name) || /^(tower|block|building)\b|\bblock$/i.test(name)) return [];
  const city = cityOf(p, name);
  return city ? [{ name, city, kind: "work", ...p, w: t.amenity === "university" || t.landuse === "commercial" ? 3 : 2 }] : [];
})], 1);

const short = (n, d) => Number(n.toFixed(d));
const save = (file, list, d) => {
  const rows = list.sort((a, b) => a.name.localeCompare(b.name) || a.city.localeCompare(b.city)).map((x) => JSON.stringify([x.name, x.city, x.kind, short(x.lat, d(x)), short(x.lng, d(x)), x.w]));
  writeFileSync(new URL(`../src/lib/${file}`, import.meta.url), `[\n${rows.join(",\n")}\n]\n`);
  console.log(file, list.length);
};
save("metros.json", metroList, () => 4);
// Areas are rounded to about 100 m. They mark the middle of an area anyway.
save("places.json", [...areaList, ...workList], (x) => (x.kind === "area" ? 3 : 4));
