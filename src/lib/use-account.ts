"use client";

import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { blockedQuery, chatsQuery, reportedQuery, roomsQuery, savedQuery } from "./queries";
import type { User } from "./types";

export const MemberContext = createContext<{ me: string; user: User; roomsLink: string } | null>(null);

/** The logged-in person, and the way back to their last search. Only for pages inside the member layout. */
export function useMember() {
  const member = useContext(MemberContext);
  if (!member) throw new Error("useMember needs MemberShell");
  return member;
}

// The member layout asks for all of this on the server. The page's loading screen shows until it arrives.

/** Rooms, and what this person did with them. */
export function useRooms() {
  const { me } = useMember();
  const [rooms, saved, blocked, reported] = useSuspenseQueries({ queries: [roomsQuery(me), savedQuery(me), blockedQuery(me), reportedQuery(me)] });
  return { rooms: rooms.data, saved: saved.data, blocked: blocked.data, reported: reported.data };
}

export const useChats = () => useSuspenseQuery(chatsQuery(useMember().me)).data;
