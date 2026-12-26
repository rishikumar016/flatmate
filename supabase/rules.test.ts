// Checks the privacy rules in schema.sql against a small local Postgres.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { localDatabase, personId as id } from "./local-database.ts";

const { db, as } = await localDatabase();
const [asha, bina, chirag, dev, newbie] = [1, 2, 3, 4, 5].map(id);
const denied = (p: Promise<unknown>, why = /permission denied|row-level security/) => assert.rejects(p, why);

const addRoom = async (user: string, area = "Sector 39", photos: string[] = []) =>
  (await as(user, `insert into rooms (area, city, lat, lng, kind, room_kind, people, rent, free_from, photos)
    values ($1, 'Gurgaon', 28.4424, 77.0505, 'Flat', 'Private', 2, 20000, '2027-01-05', $2) returning id`, [area, photos]))[0].id as string;
const sees = async (user: string, room: string) =>
  (await as(user, "select 1 from rooms where id = $1", [room])).length === 1;

let ashaRoom: string, chiragRoom: string, chat: string;

before(async () => {
  for (const [u, name, section] of [[asha, "asha", "women"], [bina, "bina", "women"], [chirag, "chirag", "men"], [dev, "dev_1", "men"]])
    await as(u, "insert into profiles (id, username, section, need) values ($1, $2, $3, 'room')", [u, name, section]);
  ashaRoom = await addRoom(asha, "Sector 39", [`${asha}/a.jpg`]);
  chiragRoom = await addRoom(chirag, "Sector 45");
});

test("each section sees only its own rooms", async () => {
  assert.equal(await sees(bina, ashaRoom), true);
  assert.equal(await sees(chirag, ashaRoom), false);
  assert.equal(await sees(dev, chiragRoom), true);
  assert.equal(await sees(bina, chiragRoom), false);
  assert.equal(await sees(newbie, ashaRoom), false);
});

test("logged-out visitors get nothing", async () => {
  for (const t of ["profiles", "travel", "rooms", "saved_rooms", "blocks", "reports", "chats", "messages"])
    await denied(as(null, `select * from ${t}`));
  await denied(as(null, "select start_chat($1, 'hi')", [ashaRoom]));
  await denied(as(null, "select delete_account()"));
  assert.equal((await as(null, "select * from storage.objects")).length, 0);
});

test("the section is locked and can't be faked", async () => {
  await denied(as(chirag, "update profiles set section = 'women'"));
  await denied(as(chirag, "insert into rooms (section, area, city, lat, lng, kind, room_kind, people, rent, free_from) values ('women', 'Sector 39', 'Gurgaon', 28.4, 77.1, 'Flat', 'Private', 2, 1, '2027-01-01')"));
  await denied(as(chirag, "update rooms set section = 'women'"));
  await denied(as(chirag, "update rooms set owner = $1", [asha]));
  await denied(as(newbie, "insert into profiles (id, username, section, need) values ($1, 'fake_one', 'women', 'room')", [dev]));
});

test("usernames are unique and never a phone number", async () => {
  const add = (name: string) => as(newbie, "insert into profiles (id, username, section, need) values ($1, $2, 'men', 'room')", [newbie, name]);
  await assert.rejects(add("ASHA"), /unique/);
  await assert.rejects(add("9876543210"), /check constraint/);
  await assert.rejects(add("a b"), /check constraint/);
});

test("people can't be browsed", async () => {
  const names = async (u: string) => (await as(u, "select username from profiles order by username")).map((r) => r.username);
  assert.deepEqual(await names(bina), ["asha", "bina"]);
  assert.deepEqual(await names(asha), ["asha"]);
  assert.deepEqual(await names(dev), ["chirag", "dev_1"]);
});

test("the office stays private and emails are out of reach", async () => {
  await as(asha, "insert into travel (name, city, kind, lat, lng) values ('Unitech Cyber Park', 'Gurgaon', 'work', 28.4431, 77.0561)");
  assert.equal((await as(asha, "select * from travel")).length, 1);
  assert.equal((await as(bina, "select * from travel")).length, 0);
  await denied(as(bina, "select * from auth.users"));
});

test("only the owner changes a room", async () => {
  await as(bina, "update rooms set rent = 1 where id = $1", [ashaRoom]);
  await as(bina, "delete from rooms where id = $1", [ashaRoom]);
  assert.equal((await as(asha, "select rent from rooms where id = $1", [ashaRoom]))[0].rent, 20000);
  await assert.rejects(addRoom(bina, "Call 9876543210"), /check constraint/);
});

test("photos follow the room", async () => {
  const add = (u: string, name: string) => as(u, "insert into storage.objects values ('room-photos', $1)", [name]);
  const count = async (u: string) => (await as(u, "select * from storage.objects")).length;
  await add(asha, `${asha}/a.jpg`);
  await add(asha, `${asha}/draft.jpg`);
  await denied(add(bina, `${asha}/b.jpg`));
  await denied(add(newbie, `${newbie}/b.jpg`));
  assert.deepEqual([await count(asha), await count(bina), await count(chirag)], [2, 1, 0]);
  await assert.rejects(addRoom(chirag, "Sector 39", [`${asha}/a.jpg`]), /check constraint/);
  await as(bina, "delete from storage.objects");
  assert.equal(await count(asha), 2);
});

test("chat works only between two people in one section", async () => {
  chat = (await as(bina, "select start_chat($1, 'Hello') id", [ashaRoom]))[0].id as string;
  assert.equal((await as(bina, "select start_chat($1, 'Again') id", [ashaRoom]))[0].id, chat);
  await as(asha, "insert into messages (chat_id, body) values ($1, 'Hi, my number is 98100')", [chat]);
  assert.equal((await as(asha, "select * from messages")).length, 3);
  for (const u of [chirag, dev, newbie]) {
    assert.equal((await as(u, "select * from messages")).length, 0);
    assert.equal((await as(u, "select * from chats")).length, 0);
    await denied(as(u, "insert into messages (chat_id, body) values ($1, 'x')", [chat]));
    await denied(as(u, "select start_chat($1, 'x')", [ashaRoom]), /available/);
  }
  await denied(as(asha, "select start_chat($1, 'x')", [ashaRoom]), /available/);
  await denied(as(asha, "insert into messages (chat_id, sender, body) values ($1, $2, 'fake')", [chat, bina]));
  await denied(as(asha, "update messages set body = 'changed'"));
  await denied(as(asha, "insert into chats (room_title, owner, seeker) values ('x', $1, $2)", [asha, bina]));
});

test("reading a chat marks only your side", async () => {
  await as(bina, "select mark_read($1)", [chat]);
  await as(chirag, "select mark_read($1)", [chat]);
  const [row] = await as(bina, "select owner_read_at = '-infinity' as owner_new, seeker_read_at > '-infinity' as seeker_done from chats");
  assert.deepEqual(row, { owner_new: true, seeker_done: true });
});

test("a filled room disappears, except for people already chatting", async () => {
  await as(chirag, "update rooms set filled = true where id = $1", [chiragRoom]);
  assert.equal(await sees(dev, chiragRoom), false);
  assert.equal(await sees(chirag, chiragRoom), true);
  await denied(as(dev, "select start_chat($1, 'x')", [chiragRoom]), /available/);
  await as(chirag, "update rooms set filled = false where id = $1", [chiragRoom]);
  await as(asha, "update rooms set filled = true where id = $1", [ashaRoom]);
  assert.equal(await sees(bina, ashaRoom), true);
  await as(asha, "update rooms set filled = false where id = $1", [ashaRoom]);
});

test("blocking works both ways and can be undone", async () => {
  await denied(as(chirag, "insert into blocks (blocked) values ($1)", [asha]));
  const second = await addRoom(asha, "Sector 40");
  const third = await addRoom(bina, "Sector 41");
  await as(bina, "insert into blocks (blocked) values ($1)", [asha]);
  assert.equal(await sees(bina, second), false);
  assert.equal(await sees(asha, third), false);
  assert.equal((await as(asha, "select * from blocks")).length, 0);
  for (const u of [asha, bina]) await denied(as(u, "insert into messages (chat_id, body) values ($1, 'x')", [chat]));
  await as(bina, "delete from blocks where blocked = $1", [asha]);
  assert.equal(await sees(bina, second), true);
  await as(asha, "insert into messages (chat_id, body) values ($1, 'back')", [chat]);
});

test("saving and reporting work only for rooms you can see", async () => {
  await as(bina, "insert into saved_rooms (room_id) values ($1)", [ashaRoom]);
  await as(bina, "insert into reports (room_id) values ($1)", [ashaRoom]);
  await as(bina, "insert into reports (person) values ($1)", [asha]);
  await denied(as(chirag, "insert into saved_rooms (room_id) values ($1)", [ashaRoom]));
  await denied(as(chirag, "insert into reports (room_id) values ($1)", [ashaRoom]));
  await denied(as(chirag, "insert into reports (person) values ($1)", [asha]));
  assert.equal((await as(asha, "select * from reports")).length, 0);
  assert.equal((await as(asha, "select * from saved_rooms")).length, 0);
});

test("limits: 5 posts and 20 messages a minute", async () => {
  for (let i = 0; i < 4; i++) await addRoom(chirag);
  await assert.rejects(addRoom(chirag), /5 posts/);
  const c = (await as(dev, "select start_chat($1, '1') id", [chiragRoom]))[0].id;
  for (let i = 0; i < 19; i++) await as(dev, "insert into messages (chat_id, body) values ($1, 'x')", [c]);
  await assert.rejects(as(dev, "insert into messages (chat_id, body) values ($1, 'x')", [c]), /Too many/);
});

test("a deleted room keeps the chat, a deleted account removes everything", async () => {
  await as(asha, "delete from rooms where id = $1", [ashaRoom]);
  const [row] = await as(bina, "select room_id, room_title from chats where id = $1", [chat]);
  assert.deepEqual(row, { room_id: null, room_title: "Private room, Sector 39, Gurgaon" });
  await as(asha, "select delete_account()");
  assert.equal((await db.query("select 1 from auth.users where id = $1", [asha])).rows.length, 0);
  assert.equal((await db.query("select 1 from rooms where owner = $1", [asha])).rows.length, 0);
  assert.equal((await as(bina, "select * from chats")).length, 0);
  assert.equal((await as(bina, "select * from profiles")).length, 1);
});

test("update 2 keeps the accounts, posts and chats that already exist", async () => {
  const old = await localDatabase(["./schema.sql"]);
  for (const [u, name] of [[asha, "asha"], [bina, "bina"]]) await old.as(u, "insert into profiles (id, username, section, need) values ($1, $2, 'women', 'room')", [u, name]);
  await old.as(asha, "insert into travel (place_id) values ('unitech')");
  await old.as(bina, "insert into travel (place_id) values ('iffco')");
  const post = "insert into rooms (sector, kind, room_kind, people, rent, free_from) values ($1, 'Flat', 'Private', 2, 20000, '2027-01-05') returning id";
  const [{ id: room }] = await old.as(asha, post, ["Sector 45"]);
  await old.as(bina, "select start_chat($1, 'Hello')", [room]);
  await old.db.exec(readFileSync(new URL("./002-delhi-ncr.sql", import.meta.url), "utf8"));
  assert.deepEqual(await old.as(bina, "select area, city, lat::float, lng::float from rooms"), [{ area: "Sector 45", city: "Gurgaon", lat: 28.445, lng: 77.066 }]);
  assert.deepEqual(await old.as(asha, "select name, kind from travel"), [{ name: "Unitech Cyber Park", kind: "work" }]);
  assert.deepEqual(await old.as(bina, "select name, kind from travel"), [{ name: "IFFCO Chowk", kind: "metro" }]);
  assert.equal((await old.as(bina, "select * from messages")).length, 1);
  await old.as(asha, "update rooms set area = 'Laxmi Nagar', city = 'Delhi', lat = 28.6361234, lng = 77.275");
  assert.equal((await old.as(bina, "select lat::float from rooms"))[0].lat, 28.636);
});
