import type { Area, Place } from "./places.ts";

export type { Area, Place };

export type Section = "women" | "men";
export type Need = "room" | "roommate";
export type HomeKind = "Flat" | "PG";
export type RoomKind = "Private" | "Shared";

export type Bills = {
  electricity: number;
  help: number;
  wifi: number;
  other: number;
};

export type Room = {
  id: string;
  section: Section;
  ownerId: string;
  /** Username only. Never store or show a real name, phone or address here. */
  owner: string;
  /** The area only, never the exact address. */
  area: Area;
  kind: HomeKind;
  roomKind: RoomKind;
  people: number;
  /** Full monthly amounts for the whole home, in rupees. */
  rent: number;
  bills: Bills;
  /** One person's deposit, in rupees. */
  deposit: number;
  /** YYYY-MM-DD */
  freeFrom: string;
  urgent: boolean;
  prefs: string[];
  about: string;
  /** Links that can be shown. New photos are data: links until the post is saved. */
  photos: string[];
  filled: boolean;
};

export type User = {
  username: string;
  section: Section;
  need: Need;
  /** Where they travel, or their room's area. Nobody else can see it. */
  place: Place;
  tags: string[];
};

export type Person = { id: string; name: string };

export type Message = { id: number; from: "me" | "them"; text: string; at: number };

export type Chat = {
  id: string;
  /** null when the post was deleted. */
  roomId: string | null;
  title: string;
  other: Person;
  otherTags: string[];
  messages: Message[];
  /** Messages after this moment are unread. */
  readAt: number;
};
