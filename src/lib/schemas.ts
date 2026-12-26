import { z } from "zod";
import type { Post } from "./api.ts";
import { isoDate } from "./rooms.ts";
import type { Area, Room, User } from "./types.ts";

// Every rule for what people may type. The database checks the same things again.

export const areaSchema = z.object({ name: z.string(), city: z.string(), lat: z.number(), lng: z.number() });
export const placeSchema = areaSchema.extend({ kind: z.enum(["metro", "area", "work"]) });

/** What /api/places accepts. */
export const placeQuerySchema = z.object({ q: z.string().trim().max(80), kind: z.literal("area").optional() });

const username = z
  .string()
  .min(3, "Use at least 3 characters.")
  .regex(/^[a-z0-9_]{3,24}$/i, "Use only letters, numbers and _ (24 at most).")
  .refine((name) => !/\d{7,}/.test(name), "Please don’t use a phone number as your username.");
/** Something that starts empty (null) and must be chosen before the form can be sent. */
const chosen = <T extends z.ZodType>(schema: T, message: string) =>
  schema.nullable().transform((value, context): NonNullable<z.output<T>> => {
    if (value !== null && value !== undefined) return value;
    context.addIssue({ code: "custom", message });
    return z.NEVER;
  });
const need = z.enum(["room", "roommate"]);
const LIST = "Start typing, then choose from the list.";

export const loginSchema = z.object({ agree: z.boolean().refine((ok) => ok, "Tick the box above to continue.") });

export const welcomeSchema = z.object({
  section: chosen(z.enum(["women", "men"]), "Choose one to continue."),
  need: chosen(need, "Choose one to continue."),
  place: chosen(placeSchema, LIST),
  username,
});

export const profileSchema = z.object({ username, need, place: chosen(placeSchema, LIST), tags: z.array(z.string()).max(10) });

export type ProfileValues = z.input<typeof profileSchema>;
export const profileValues = ({ username, need, place, tags }: User): ProfileValues => ({ username, need, place, tags });

export const messageSchema = z.object({
  text: z.string().trim().min(1, "Write a message first.").max(1000, "Keep it under 1,000 characters."),
});

/** Boxes hold text, so an empty one stays empty. It becomes a number when the form is sent. */
const money = z.string().regex(/^\d{0,7}$/, "Use numbers only, up to 7 digits.").transform(Number);

export const MAX_PHOTOS = 5;
export const postSchema = z.object({
  area: chosen(areaSchema, "Choose your area from the list."),
  kind: z.enum(["Flat", "PG"]),
  roomKind: z.enum(["Private", "Shared"]),
  people: z.number().int().min(2).max(6),
  rent: money.refine((n) => n > 0, "Add the monthly rent."),
  electricity: money,
  help: money,
  wifi: money,
  other: money,
  deposit: money,
  photos: z.array(z.string()).max(MAX_PHOTOS),
  freeFrom: z.iso.date("Choose the date the room is free from."),
  urgent: z.boolean(),
  prefs: z.array(z.string()),
  about: z.string().trim().max(600, "Keep it under 600 characters."),
});
export type PostValues = z.input<typeof postSchema>;

export const toPost = ({ electricity, help, wifi, other, ...post }: z.output<typeof postSchema>): Post => ({
  ...post, bills: { electricity, help, wifi, other },
});

export const newPost = (area: Area | null): PostValues => ({
  area, kind: "Flat", roomKind: "Private", people: 2,
  rent: "", electricity: "", help: "", wifi: "", other: "", deposit: "",
  photos: [], freeFrom: isoDate(new Date()), urgent: false, prefs: [], about: "",
});

export function postFromRoom(r: Room): PostValues {
  const text = (n: number) => (n ? String(n) : "");
  return {
    area: r.area, kind: r.kind, roomKind: r.roomKind, people: r.people,
    rent: text(r.rent), electricity: text(r.bills.electricity), help: text(r.bills.help), wifi: text(r.bills.wifi), other: text(r.bills.other), deposit: text(r.deposit),
    photos: r.photos, freeFrom: r.freeFrom, urgent: r.urgent, prefs: r.prefs, about: r.about,
  };
}
