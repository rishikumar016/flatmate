import { metros, type Area, type Place } from "./places.ts";
import type { HomeKind, Room, RoomKind } from "./types.ts";

export const billTotal = (r: Pick<Room, "bills">) =>
  Object.values(r.bills).reduce((sum, n) => sum + n, 0);

export const homeTotal = (r: Pick<Room, "rent" | "bills">) => r.rent + billTotal(r);

/** What one person pays every month, bills included. */
export const share = (r: Pick<Room, "rent" | "bills" | "people">) =>
  Math.round(homeTotal(r) / Math.max(1, r.people));

export const rupees = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

type Point = Pick<Place, "lat" | "lng">;

/** Straight-line distance in kilometres. */
export function kmBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Distance from the middle of the room's area, rounded to 0.5 km.
 * It is rough on purpose, so nobody can work out the address from it.
 */
export const roomKm = (area: Point, place: Point) => Math.max(0.5, Math.round(kmBetween(area, place) * 2) / 2);

export function nearestMetro(area: Area) {
  const metro = metros.reduce((best, m) => (kmBetween(area, m) < kmBetween(area, best) ? m : best));
  return { metro, km: roomKm(area, metro) };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const india = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** The day in Delhi, like 2027-01-05, wherever the server is. Today unless a time is given. */
export const dayInDelhi = (at: number = Date.now()) => india.format(at);

/** The day a calendar shows. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "from 5 January", or "available now" once that day has come. */
export function freeText(freeFrom: string, today: string) {
  if (!freeFrom) return "date not set";
  if (freeFrom <= today) return "available now";
  const [year, month, day] = freeFrom.split("-").map(Number);
  const name = MONTHS[month - 1];
  if (!name) return "date not set";
  return `from ${day} ${name}${year - Number(today.slice(0, 4)) > 1 ? ` ${year}` : ""}`;
}

export type Filters = {
  /** null: anywhere, so distance doesn't count. */
  place: Place | null;
  maxShare: number | null;
  moveBy: string;
  km: number;
  kinds: HomeKind[];
  roomKinds: RoomKind[];
  prefs: string[];
  urgent: boolean;
};

export const emptyFilters = {
  maxShare: null,
  moveBy: "",
  km: 10,
  kinds: [],
  roomKinds: [],
  prefs: [],
  urgent: false,
} satisfies Omit<Filters, "place">;

/** Matching rooms, nearest first, then cheapest. Without a place they keep their order, newest first. */
export function searchRooms(rooms: Room[], f: Filters) {
  return rooms
    .map((room) => ({ room, km: f.place && roomKm(room.area, f.place) }))
    .filter(
      ({ room, km }) =>
        !room.filled &&
        (km === null || km <= f.km) &&
        (f.maxShare === null || share(room) <= f.maxShare) &&
        (!f.moveBy || room.freeFrom <= f.moveBy) &&
        (!f.kinds.length || f.kinds.includes(room.kind)) &&
        (!f.roomKinds.length || f.roomKinds.includes(room.roomKind)) &&
        f.prefs.every((p) => room.prefs.includes(p)) &&
        (!f.urgent || room.urgent),
    )
    .sort((a, b) => (a.km === null || b.km === null ? 0 : a.km - b.km || share(a.room) - share(b.room)));
}
