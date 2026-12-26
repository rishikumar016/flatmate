import { defaultPlace, type Place } from "./places.ts";
import { db, googleReady, type Db } from "./supabase.ts";
import type { Chat, Message, Person, Room, User } from "./types.ts";

// Every request to Supabase. Nothing is remembered here except photo links: TanStack Query
// keeps the answers (see queries.ts). The database rules decide what each person may read or change.
// Reading works on the server and in the browser, so those functions are told which connection to use.

export const OFFLINE = "That didn’t work. Check your internet and try again.";
/** The database answered, so the internet works and the fault is ours. */
export const OUR_FAULT = "Something went wrong on our side, not with your internet. Please try again in a few minutes.";
const BUCKET = "room-photos";

/** An error whose message is written for people. `code` is set when the database itself refused. */
export class Problem extends Error {
  code: string;
  constructor(message: string, code = "") {
    super(message);
    this.code = code;
  }
}

/** What to show for any error. */
export const words = (e: Error) => (e instanceof Problem ? e.message : OFFLINE);

type Failure = { code?: string; message: string };

/** P0001 errors are written for people in schema.sql. Everything else gets a plain sentence. Without a code, the request never arrived. */
function problem(e: Failure, sentences: Record<string, string> = {}) {
  const code = e.code ?? "";
  return new Problem(sentences[code] ?? (code === "P0001" ? e.message : code ? OUR_FAULT : OFFLINE), code);
}

async function take<T>(question: PromiseLike<{ data: unknown; error: Failure | null }>, sentences?: Record<string, string>) {
  const { data, error } = await question;
  if (error) throw problem(error, sentences);
  return data as T;
}

/** For adding something that may already be there, for example from another tab (23505). */
async function add(question: PromiseLike<{ error: Failure | null }>) {
  const { error } = await question;
  if (error && error.code !== "23505") throw problem(error);
}

const table = (name: string) => db().from(name);

type RoomRow = {
  id: string; owner: string; section: Room["section"]; area: string; city: string; lat: number; lng: number; kind: Room["kind"]; room_kind: Room["roomKind"]; people: number;
  rent: number; electricity: number; help: number; wifi: number; other: number; deposit: number;
  free_from: string; urgent: boolean; prefs: string[]; about: string; photos: string[]; filled: boolean;
};
type ChatRow = { id: string; room_id: string | null; room_title: string; owner: string; seeker: string; owner_read_at: string; seeker_read_at: string };
export type MessageRow = { id: number; chat_id: string; sender: string; body: string; created_at: string };
type PersonRow = { id: string; username: string; tags: string[] };
export type People = Record<string, PersonRow>;

const nameOf = (people: People, id: string) => people[id]?.username ?? "Someone";

// Photos

/** Photos are private, so each one needs a temporary link. Links last a day and are reused for 12 hours, by the same person only. */
const allLinks = new WeakMap<Db, Map<string, { url: string; at: number }>>();
function linksOf(from: Db) {
  const links = allLinks.get(from) ?? new Map<string, { url: string; at: number }>();
  allLinks.set(from, links);
  return links;
}

/** The photo's place in storage, which is part of its link. */
const pathsOf = (urls: string[]) => urls.flatMap((url) => decodeURIComponent(url).split("?")[0].split(`/${BUCKET}/`)[1] ?? []);

/** Keeps using links the server made, so photos on the screen aren't downloaded again. */
export function keepPhotoLinks(rooms: Room[], at: number) {
  const links = linksOf(db());
  for (const url of rooms.flatMap((r) => r.photos)) for (const path of pathsOf([url])) if (!links.has(path)) links.set(path, { url, at });
}

async function linkPhotos(from: Db, paths: string[]) {
  const links = linksOf(from);
  const old = Date.now() - 12 * 3600_000;
  const needed = [...new Set(paths)].filter((p) => (links.get(p)?.at ?? 0) < old);
  for (let i = 0; i < needed.length; i += 200) {
    const { data } = await from.storage.from(BUCKET).createSignedUrls(needed.slice(i, i + 200), 24 * 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) links.set(d.path, { url: d.signedUrl, at: Date.now() });
  }
  return links;
}

// Reading

const toRoom = (r: RoomRow, owner: string, links: ReturnType<typeof linksOf>): Room => ({
  id: r.id, section: r.section, ownerId: r.owner, owner, area: { name: r.area, city: r.city, lat: r.lat, lng: r.lng }, kind: r.kind, roomKind: r.room_kind, people: r.people,
  rent: r.rent, bills: { electricity: r.electricity, help: r.help, wifi: r.wifi, other: r.other }, deposit: r.deposit,
  freeFrom: r.free_from, urgent: r.urgent, prefs: r.prefs, about: r.about, filled: r.filled,
  photos: r.photos.flatMap((p) => links.get(p)?.url ?? []),
});

export const toMessage = (m: MessageRow, me: string): Message => ({
  id: m.id, from: m.sender === me ? "me" : "them", text: m.body, at: Date.parse(m.created_at),
});

/** null until onboarding is finished. */
export async function getProfile(from: Db, me: string): Promise<User | null> {
  const [profiles, places] = await Promise.all([
    take<Omit<User, "place">[]>(from.from("profiles").select("username, section, need, tags").eq("id", me)),
    take<Place[]>(from.from("travel").select("name, city, kind, lat, lng")),
  ]);
  return profiles.length ? { ...profiles[0], place: places[0] ?? defaultPlace } : null;
}

export const getPeople = async (from: Db): Promise<People> =>
  Object.fromEntries((await take<PersonRow[]>(from.from("profiles").select("id, username, tags").limit(1000))).map((p) => [p.id, p]));

/** Everyone's rooms in the person's own section, newest first, including their own. */
export async function getRooms(from: Db, known: Promise<People>): Promise<Room[]> {
  const [rows, people] = await Promise.all([take<RoomRow[]>(from.from("rooms").select("*").order("created_at", { ascending: false }).limit(500)), known]);
  const links = await linkPhotos(from, rows.flatMap((r) => r.photos));
  return rows.map((r) => toRoom(r, nameOf(people, r.owner), links));
}

export const getSaved = async (from: Db) => (await take<{ room_id: string }[]>(from.from("saved_rooms").select("room_id"))).map((s) => s.room_id);

export async function getBlocked(from: Db, known: Promise<People>): Promise<Person[]> {
  const [rows, people] = await Promise.all([take<{ blocked: string }[]>(from.from("blocks").select("blocked")), known]);
  return rows.map((b) => ({ id: b.blocked, name: nameOf(people, b.blocked) }));
}

/** Ids of rooms and people. */
export const getReported = async (from: Db) =>
  (await take<{ room_id: string | null; person: string | null }[]>(from.from("reports").select("room_id, person"))).flatMap((r) => r.room_id ?? r.person ?? []);

export async function getChats(from: Db, me: string, known: Promise<People>): Promise<Chat[]> {
  const [rows, messages, people] = await Promise.all([
    take<ChatRow[]>(from.from("chats").select("*").limit(500)),
    take<MessageRow[]>(from.from("messages").select("*").order("id", { ascending: false }).limit(1000)),
    known,
  ]);
  return rows.map((c) => {
    const mine = c.owner === me;
    const otherId = mine ? c.seeker : c.owner;
    return {
      id: c.id, roomId: c.room_id, title: c.room_title,
      other: { id: otherId, name: nameOf(people, otherId) },
      otherTags: people[otherId]?.tags ?? [],
      messages: messages.filter((m) => m.chat_id === c.id).map((m) => toMessage(m, me)).reverse(),
      readAt: Date.parse(mine ? c.owner_read_at : c.seeker_read_at) || 0,
    };
  });
}

// Login

/** Leaves for Google's page. Throws only when that isn't possible. */
export async function login() {
  if (!(await googleReady().catch(() => Promise.reject(new Problem(OFFLINE))))) throw new Problem("Google login isn’t switched on yet.");
  const { error } = await db().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${location.origin}/`, queryParams: { prompt: "select_account" } },
  });
  if (error) throw new Problem(OFFLINE);
}

/** The page notices by itself and leaves (see session.ts). */
export const logout = async () => void (await db().auth.signOut({ scope: "local" }));

// Changing

const TAKEN = { "23505": "That username is taken." };

export async function createUser(me: string, { place, ...profile }: User) {
  try {
    await take(table("profiles").insert({ id: me, ...profile }), TAKEN);
  } catch (e) {
    // 23503: the account was deleted on another device.
    if (e instanceof Problem && e.code === "23503") await logout();
    throw e;
  }
  await table("travel").insert(place);
}

export type ProfileChange = Omit<User, "section">;

/** The section is chosen once at sign-up, so it is never sent here (and the database refuses it). */
export async function updateUser(me: string, { username, need, tags, place }: ProfileChange) {
  await take(table("profiles").update({ username, need, tags }).eq("id", me), TAKEN);
  const changed = await take<unknown[]>(table("travel").update(place).eq("user_id", me).select("name"));
  if (!changed.length) await take(table("travel").insert(place));
}

/** Removes the person's photos, then the account with everything in it. */
export async function deleteAccount(me: string) {
  const photos = db().storage.from(BUCKET);
  const { data: files, error } = await photos.list(me, { limit: 100 });
  if (error) throw new Problem(OFFLINE);
  if (files.length) {
    const removed = await photos.remove(files.map((f) => `${me}/${f.name}`));
    if (removed.error) throw new Problem(OFFLINE);
  }
  await take(db().rpc("delete_account"));
  await logout();
}

export const saveRoom = async (id: string, on: boolean) =>
  on ? add(table("saved_rooms").insert({ room_id: id })) : void (await take(table("saved_rooms").delete().eq("room_id", id)));

export const block = async (person: string, on: boolean) =>
  on ? add(table("blocks").insert({ blocked: person })) : void (await take(table("blocks").delete().eq("blocked", person)));

export const report = async (kind: "room_id" | "person", id: string, on: boolean) =>
  on ? add(table("reports").insert(kind === "room_id" ? { room_id: id } : { person: id })) : void (await take(table("reports").delete().eq(kind, id)));

export type Post = Omit<Room, "id" | "owner" | "ownerId" | "section" | "filled">;

/** Adds a post, or changes `old`. New photos are uploaded first. */
export async function savePost(me: string, owner: string, post: Post, old?: Room): Promise<Room> {
  const bucket = db().storage.from(BUCKET);
  const added: string[] = [];
  const photos: string[] = [];
  try {
    for (const photo of post.photos) {
      if (!photo.startsWith("data:")) {
        photos.push(...pathsOf([photo]));
        continue;
      }
      const path = `${me}/${crypto.randomUUID()}.jpg`;
      const { error } = await bucket.upload(path, await (await fetch(photo)).blob(), { contentType: "image/jpeg" });
      if (error) throw new Problem(OFFLINE);
      added.push(path);
      photos.push(path);
    }
    const row = {
      area: post.area.name, city: post.area.city, lat: post.area.lat, lng: post.area.lng, kind: post.kind, room_kind: post.roomKind, people: post.people, rent: post.rent, ...post.bills,
      deposit: post.deposit, free_from: post.freeFrom, urgent: post.urgent, prefs: post.prefs, about: post.about, photos,
    };
    const saved = await take<RoomRow>((old ? table("rooms").update(row).eq("id", old.id) : table("rooms").insert(row)).select("*").single());
    const dropped = pathsOf(old?.photos ?? []).filter((p) => !photos.includes(p));
    if (dropped.length) void bucket.remove(dropped);
    return toRoom(saved, owner, await linkPhotos(db(), photos));
  } catch (e) {
    if (added.length) void bucket.remove(added);
    throw e;
  }
}

export const setFilled = async (id: string, filled: boolean) => void (await take(table("rooms").update({ filled }).eq("id", id)));

export async function deletePost(room: Room) {
  await take(table("rooms").delete().eq("id", room.id));
  const photos = pathsOf(room.photos);
  if (photos.length) void db().storage.from(BUCKET).remove(photos);
}

/** Sends the first message about a room and returns the chat's id. */
export const startChat = (roomId: string, text: string) => take<string>(db().rpc("start_chat", { room: roomId, body: text.trim() }));

export const sendMessage = (chatId: string, text: string) =>
  // 42501: the database refused, because one of the two blocked the other.
  take<MessageRow>(table("messages").insert({ chat_id: chatId, body: text.trim() }).select("*").single(), { "42501": "You can’t send messages in this chat any more." });

export const markRead = async (chatId: string) => void (await take(db().rpc("mark_read", { chat: chatId })));
