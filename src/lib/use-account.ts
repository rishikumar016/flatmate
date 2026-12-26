"use client";

import { useQuery, useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { blockedQuery, chatsQuery, profileQuery, reportedQuery, roomsQuery, savedQuery } from "./queries";
import { useSession } from "./session";
import type { User } from "./types";

/** Who is using the website right now. */
export type Account =
  | { status: "loading" }
  | { status: "out"; problem: string }
  | { status: "failed"; error: Error; retry: () => void }
  /** Logged in, but onboarding isn't finished. */
  | { status: "new"; me: string }
  | { status: "member"; me: string; user: User };

export function useAccount(): Account {
  const session = useSession();
  const { data: user, error, isFetching, refetch } = useQuery(profileQuery(session?.me ?? ""));
  if (!session) return { status: "loading" };
  if (!session.me) return { status: "out", problem: session.problem };
  if (user) return { status: "member", me: session.me, user };
  if (user === null) return { status: "new", me: session.me };
  return error && !isFetching ? { status: "failed", error, retry: () => void refetch() } : { status: "loading" };
}

export const MemberContext = createContext<{ me: string; user: User; roomsLink: string } | null>(null);

/** The logged-in person, and the way back to their last search. Only for pages inside the member layout. */
export function useMember() {
  const member = useContext(MemberContext);
  if (!member) throw new Error("useMember needs MemberShell");
  return member;
}

/** Rooms, and what this person did with them. The page's loading screen shows until everything is here. */
export function useRooms() {
  const { me } = useMember();
  const [rooms, saved, blocked, reported] = useSuspenseQueries({ queries: [roomsQuery(me), savedQuery(me), blockedQuery(me), reportedQuery(me)] });
  return { rooms: rooms.data, saved: saved.data, blocked: blocked.data, reported: reported.data };
}

export const useChats = () => useSuspenseQuery(chatsQuery(useMember().me)).data;
