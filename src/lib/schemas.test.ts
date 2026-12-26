import assert from "node:assert/strict";
import { test } from "node:test";
import type { z } from "zod";
import { sampleRooms } from "./sample-rooms.ts";
import { loginSchema, messageSchema, newPost, placeQuerySchema, postFromRoom, postSchema, profileSchema, toPost, welcomeSchema } from "./schemas.ts";

const place = { name: "Rajiv Chowk", city: "Delhi", kind: "metro", lat: 28.6328, lng: 77.2195 };
/** The message under each box, or {} when everything is fine. */
const problems = (schema: z.ZodType, value: unknown) =>
  Object.fromEntries((schema.safeParse(value).error?.issues ?? []).map((i) => [i.path.join("."), i.message]));

test("sign-up needs a section, a need, a place from the list and a safe username", () => {
  const good = { section: "women", need: "room", place, username: "asha_1" };
  assert.deepEqual(problems(welcomeSchema, good), {});
  assert.deepEqual(problems(welcomeSchema, { section: null, need: null, place: null, username: "asha_1" }), {
    section: "Choose one to continue.", need: "Choose one to continue.", place: "Start typing, then choose from the list.",
  });
  assert.match(problems(welcomeSchema, { ...good, username: "" }).username, /at least 3|only letters/);
  assert.match(problems(welcomeSchema, { ...good, username: "a b c" }).username, /only letters/);
  assert.match(problems(welcomeSchema, { ...good, username: "x".repeat(25) }).username, /24 at most/);
  for (const username of ["9876543210", "asha9876543210"]) assert.match(problems(welcomeSchema, { ...good, username }).username, /phone number/);
  assert.match(problems(profileSchema, { ...good, tags: [], username: "call9876543210" }).username, /phone number/);
});

test("the box must be ticked before login", () => {
  assert.deepEqual([problems(loginSchema, { agree: true }), problems(loginSchema, { agree: false }).agree], [{}, "Tick the box above to continue."]);
});

test("a post needs an area, a rent and a date", () => {
  assert.deepEqual(problems(postSchema, { ...newPost(null), freeFrom: "" }), {
    area: "Choose your area from the list.", rent: "Add the monthly rent.", freeFrom: "Choose the date the room is free from.",
  });
  const good = { ...newPost(sampleRooms[0].area), rent: "24000" };
  assert.deepEqual(problems(postSchema, good), {});
  assert.ok(problems(postSchema, { ...good, rent: "24,000" }).rent);
  assert.ok(problems(postSchema, { ...good, deposit: "-5" }).deposit);
  assert.ok(problems(postSchema, { ...good, photos: Array(6).fill("x") }).photos);
  assert.ok(problems(postSchema, { ...good, about: "x".repeat(601) }).about);
});

test("editing a post without changes gives the same post", () => {
  for (const { area, kind, roomKind, people, rent, bills, deposit, photos, freeFrom, urgent, prefs, about } of sampleRooms)
    assert.deepEqual(toPost(postSchema.parse(postFromRoom({ ...sampleRooms[0], area, kind, roomKind, people, rent, bills, deposit, photos, freeFrom, urgent, prefs, about }))),
      { area, kind, roomKind, people, rent, bills, deposit, photos, freeFrom, urgent, prefs, about });
});

test("messages are trimmed and can't be empty", () => {
  assert.equal(messageSchema.parse({ text: "  Hello  " }).text, "Hello");
  assert.equal(problems(messageSchema, { text: "   " }).text, "Write a message first.");
});

test("the place search refuses odd requests", () => {
  assert.deepEqual(placeQuerySchema.parse({ q: " laxmi " }), { q: "laxmi" });
  for (const bad of [{}, { q: "x".repeat(81) }, { q: "a", kind: "work" }]) assert.equal(placeQuerySchema.safeParse(bad).success, false);
});
