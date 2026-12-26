"use client";

import { useEffect } from "react";
import { db } from "./supabase.ts";

/** Calls `leave` when this person logs out, here or in another tab, or when someone else logs in. Returns a function that stops. */
export function followLogin(me: string, leave: () => void) {
  const { data } = db().auth.onAuthStateChange((event, login) => {
    if (event === "SIGNED_OUT" || (login && login.user.id !== me)) leave();
  });
  return () => data.subscription.unsubscribe();
}

/** A full page load, so nothing about the last person stays in memory. proxy.ts then picks the right page. */
export const useFollowLogin = (me: string) => useEffect(() => followLogin(me, () => location.replace("/")), [me]);
