import "server-only";

import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { OFFLINE, Problem } from "./api.ts";
import { cookieOptions, project, type Db } from "./supabase.ts";

/** Supabase as the person who sent this request. Made once per request, and never shared between people. */
export const serverDb = cache(async (): Promise<Db> => {
  const jar = await cookies();
  // Supabase checks the clock from here on, so this must run for each request and never while preparing pages.
  await io();
  return createServerClient(...project(), {
    cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Pages can't change cookies, and don't need to: proxy.ts has already renewed the login.
        }
      },
    },
  });
});

/** The logged-in person's id, or null. The signature is checked, so a made-up cookie doesn't work. */
export const currentPerson = cache(async () => {
  const { data, error } = await (await serverDb()).auth.getClaims();
  if (error && isAuthRetryableFetchError(error)) throw new Problem(OFFLINE);
  return data?.claims.sub ?? null;
});
