// Runs the website's data code against the local stand-in for Supabase, with the real database rules.
import { dehydrate, hydrate, MutationObserver, type MutationObserverOptions } from "@tanstack/react-query";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { personId } from "../../supabase/local-database.ts";
import { localServer, session } from "../../supabase/local-server.ts";
import { logout, Problem } from "./api.ts";
import * as q from "./queries.ts";
import { sampleRooms } from "./sample-rooms.ts";
import { followLogin } from "./session.ts";
import { connect, db } from "./supabase.ts";
import type { User } from "./types.ts";
import { isMemberPage } from "./wanted.ts";

const local = await localServer();
process.env.NEXT_PUBLIC_SUPABASE_URL = local.url;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

// The login is kept in cookies, like in a browser.
const jar = new Map<string, string>();
connect({
  getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
});

const told: string[] = [];
const client = q.newClient((message) => told.push(message));
let me = "";
let left = false;
let stop = () => {};

const until = async (check: () => unknown) => {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail(`waited too long: ${check}`);
};
const enter = async (n: number) => {
  const { error } = await db().auth.setSession(session(personId(n)));
  assert.equal(error, null);
  me = personId(n);
  left = false;
  stop = followLogin(me, () => (left = true));
};
const leave = async () => {
  void logout();
  await until(() => left);
  stop();
  // The website loads a fresh page here.
  client.clear();
};
/** What a button does. Returns the answer, or the message a person would see. */
async function change<T, V, C>(options: MutationObserverOptions<T, Error, V, C>, variables: V): Promise<T | string> {
  try {
    return await new MutationObserver(client, options).mutate(variables);
  } catch (e) {
    assert.ok(e instanceof Problem, String(e));
    return e.message;
  }
}
/** Straight from the database, not from memory. */
const fresh = {
  profile: () => client.fetchQuery({ ...q.profileQuery(me), staleTime: 0 }),
  rooms: () => client.fetchQuery({ ...q.roomsQuery(me), staleTime: 0 }),
  saved: () => client.fetchQuery({ ...q.savedQuery(me), staleTime: 0 }),
  blocked: () => client.fetchQuery({ ...q.blockedQuery(me), staleTime: 0 }),
  reported: () => client.fetchQuery({ ...q.reportedQuery(me), staleTime: 0 }),
  chats: () => client.fetchQuery({ ...q.chatsQuery(me), staleTime: 0 }),
};
const metro = { name: "Rajiv Chowk", city: "Delhi", kind: "metro" as const, lat: 28.6328, lng: 77.2195 };
const work = { name: "Unitech Cyber Park", city: "Gurgaon", kind: "work" as const, lat: 28.4431, lng: 77.0561 };
const person = (username: string, section: "women" | "men"): User => ({ username, section, need: "room", place: metro, tags: ["Vegetarian"] });
const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
const post = { ...sampleRooms[0], photos: [photo] };
let room = "", chat = "";

after(async () => {
  await leave();
  await db().auth.stopAutoRefresh();
  db().realtime.disconnect();
  local.server.close();
  local.server.closeAllConnections();
});

test("a new person signs up and comes back later", async () => {
  await enter(1);
  assert.equal(await fresh.profile(), null);
  await change(q.createUserMutation(me), person("asha", "women"));
  assert.deepEqual(client.getQueryData(q.profileQuery(me).queryKey), person("asha", "women"));
  await leave();
  assert.equal(jar.size, 0, "logging out removes the login cookies");
  await enter(1);
  assert.deepEqual(await fresh.profile(), person("asha", "women"));
});

test("the profile can change, but the section can't", async () => {
  await change(q.updateUserMutation(me), { username: "asha_new", need: "roommate", place: work, tags: [] });
  const expected = { username: "asha_new", section: "women" as const, need: "roommate" as const, place: work, tags: [] };
  assert.deepEqual(client.getQueryData(q.profileQuery(me).queryKey), expected);
  assert.deepEqual(await fresh.profile(), expected);
});

test("a post keeps its photo, and changes are saved", async () => {
  assert.deepEqual(await fresh.rooms(), []);
  const saved = await change(q.savePostMutation(me), { post });
  assert.ok(typeof saved === "object");
  room = saved.id;
  assert.deepEqual([saved.owner, saved.area, local.files.size], ["asha_new", post.area, 1]);
  assert.deepEqual(client.getQueryData(q.roomsQuery(me).queryKey), [saved]);
  assert.equal((await fetch(saved.photos[0])).status, 200);
  await change(q.savePostMutation(me), { post: { ...saved, rent: 50000, photos: [...saved.photos, photo] }, old: saved });
  const [changed] = await fresh.rooms();
  assert.deepEqual([changed.id, changed.rent, changed.photos.length, changed.bills], [room, 50000, 2, post.bills]);
  await change(q.savePostMutation(me), { post: { ...changed, photos: changed.photos.slice(0, 1) }, old: changed });
  await until(() => local.files.size === 1);
  await leave();
});

test("a man sees none of it", async () => {
  await enter(3);
  assert.equal(await change(q.createUserMutation(me), person("ASHA_new", "men")), "That username is taken.");
  await change(q.createUserMutation(me), person("chirag", "men"));
  assert.deepEqual(await fresh.rooms(), []);
  assert.equal(await change(q.startChatMutation(me), { roomId: room, text: "hi" }), "This room isn’t available.");
  await leave();
});

test("another woman finds it, saves it and starts a chat", async () => {
  await enter(2);
  await change(q.createUserMutation(me), person("bina", "women"));
  const [found] = await fresh.rooms();
  assert.equal(found.owner, "asha_new");
  assert.equal((await fetch(found.photos[0])).status, 200);
  assert.deepEqual([await fresh.saved(), await fresh.reported(), await fresh.chats()], [[], [], []]);
  await change(q.saveRoomMutation(me), { id: room, on: true });
  await change(q.reportMutation(me), { kind: "room_id", id: room, on: true });
  chat = await change(q.startChatMutation(me), { roomId: room, text: " Hello " });
  await fresh.chats();
  await change(q.sendMessageMutation(me), { chatId: chat, text: "Can I visit?" });
  const shown = client.getQueryData(q.chatsQuery(me).queryKey);
  assert.deepEqual(shown?.[0].messages.map((m) => [m.from, m.text]), [["me", "Hello"], ["me", "Can I visit?"]]);
  assert.deepEqual([await fresh.saved(), await fresh.reported(), await fresh.chats()], [[room], [room], shown]);
  await leave();
});

test("the owner sees unread messages, reads them and replies", async () => {
  await enter(1);
  const [c] = await fresh.chats();
  assert.deepEqual([c.other.name, c.otherTags, q.unread(c)], ["bina", ["Vegetarian"], 2]);
  await change(q.markReadMutation(me), chat);
  assert.equal(q.unread(client.getQueryData(q.chatsQuery(me).queryKey)![0]), 0);
  await change(q.sendMessageMutation(me), { chatId: chat, text: "Yes, Sunday" });
  assert.equal(q.unread((await fresh.chats())[0]), 0);
  await leave();
});

test("blocking hides rooms and stops messages for both, and can be undone", async () => {
  await enter(2);
  const other = (await fresh.chats())[0].other;
  await fresh.blocked();
  await change(q.blockMutation(me), { person: other, on: true });
  assert.deepEqual(await fresh.blocked(), [{ id: personId(1), name: "asha_new" }]);
  assert.match(String(await change(q.sendMessageMutation(me), { chatId: chat, text: "x" })), /any more/);
  await change(q.blockMutation(me), { person: other, on: false });
  assert.deepEqual([(await fresh.blocked()).length, (await fresh.rooms()).length], [0, 1]);
  await change(q.sendMessageMutation(me), { chatId: chat, text: "back" });
});

test("a change shows at once, and goes back if the database refuses", async () => {
  await fresh.saved();
  const wrong = "00000000-0000-4000-8000-0000000000ff";
  const seen: (string[] | undefined)[] = [];
  const stopWatching = client.getQueryCache().subscribe(() => seen.push(client.getQueryData(q.savedQuery(me).queryKey)));
  await change(q.saveRoomMutation(me), { id: wrong, on: true });
  stopWatching();
  assert.ok(seen.some((s) => s?.includes(wrong)));
  assert.deepEqual(client.getQueryData(q.savedQuery(me).queryKey), [room]);
  assert.equal(told.length, 1);
  await leave();
});

test("someone else logging in, in another tab, is noticed", async () => {
  await enter(1);
  await db().auth.setSession(session(personId(2)));
  await until(() => left);
  stop();
  client.clear();
});

test("the server's answers reach the browser, except the list of usernames", async () => {
  await enter(2);
  const server = q.newClient(() => {}, db());
  const rooms = server.fetchQuery(q.roomsQuery(me));
  void server.prefetchQuery(q.savedQuery(me));
  const sent = dehydrate(server);
  assert.deepEqual(sent.queries.map((s) => s.queryKey[1]), ["rooms", "saved"]);
  hydrate(client, sent);
  await until(() => client.getQueryData(q.roomsQuery(me).queryKey));
  assert.deepEqual(client.getQueryData(q.roomsQuery(me).queryKey), await rooms);
  assert.deepEqual((await fresh.rooms())[0].photos, (await rooms)[0].photos, "photo links are kept");
  await leave();
});

test("only our own member pages are remembered for after the login", () => {
  assert.ok(["/rooms", "/rooms/1?near=any", "/chats?chat=2", "/profile"].every(isMemberPage));
  assert.ok(!["", "/", "//evil.com", "https://evil.com", "/roomsevil.com", "/rooms\\evil", "/auth/callback", "/welcome"].some(isMemberPage));
});

test("deleting an account removes the person, photos and chats", async () => {
  await enter(1);
  await fresh.rooms();
  await change(q.fillMutation(me), { id: room, filled: true });
  assert.equal((await fresh.rooms())[0].filled, true);
  await change(q.deleteAccountMutation(me), undefined);
  await until(() => left);
  stop();
  client.clear();
  assert.equal(local.files.size, 0);
  await enter(2);
  assert.deepEqual([await fresh.chats(), await fresh.rooms(), await fresh.saved()], [[], [], []]);
});

test("without a connection the last answer stays and a message appears", async () => {
  const before = await fresh.profile();
  told.length = 0;
  const real = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new TypeError("offline"));
  await assert.rejects(fresh.profile());
  globalThis.fetch = real;
  assert.deepEqual(client.getQueryData(q.profileQuery(me).queryKey), before);
  assert.match(told.join(), /internet/);
});
