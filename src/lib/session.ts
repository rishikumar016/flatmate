"use client";

import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { forgetPhotos } from "./api.ts";
import { db } from "./supabase.ts";

export type Session = {
  /** The logged-in person's id, or null. */
  me: string | null;
  /** Why the last login didn't finish, if it didn't. */
  problem: string;
};

let session: Session | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const getSession = () => session;

/** null while the page is loading. */
export const useSession = () => useSyncExternalStore<Session | null>(subscribe, getSession, () => null);

/** Follows logins and logouts, and forgets the last person's data. Returns a function that stops. */
export function watchSession(client: QueryClient) {
  const returned = new URLSearchParams(typeof window === "undefined" ? "" : location.search);
  // The technical reason helps while setting up, but means nothing to visitors.
  const reason = process.env.NODE_ENV === "development" ? returned.get("error_description") : null;
  const problem = returned.has("error") ? `Login didn’t finish. Please try again.${reason ? ` Reason: ${reason}` : ""}` : "";
  const { data } = db().auth.onAuthStateChange((_event, login) => {
    const me = login?.user.id ?? null;
    // Supabase must finish this callback before it can answer other questions.
    setTimeout(() => {
      if (session && session.me === me) return;
      const leaving = !!session?.me;
      session = { me, problem: me || leaving ? "" : problem };
      listeners.forEach((l) => l());
      if (!leaving) return;
      client.clear();
      forgetPhotos();
    }, 0);
  });
  return () => data.subscription.unsubscribe();
}
