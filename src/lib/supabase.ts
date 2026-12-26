import { createBrowserClient, type CookieMethodsBrowser, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Db = SupabaseClient;

/** The login is kept in cookies, so proxy.ts and the server can see who is asking. */
export const cookieOptions: CookieOptions = { secure: process.env.NODE_ENV === "production" };

/** The publishable key is safe in the browser: the database rules decide what each person sees. */
export function project() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Add the Supabase URL and publishable key to .env.local, then restart.");
  return [url, key] as const;
}

let client: Db | null = null;

/** Opens the browser's connection. Tests have no browser, so they bring their own cookies. */
export const connect = (cookies?: CookieMethodsBrowser): Db =>
  // The server finishes the Google login (auth/callback), so the browser must not try as well.
  (client = createBrowserClient(...project(), { cookies, cookieOptions, auth: { detectSessionInUrl: false } }));

/** The browser's one connection to Supabase. On the server it would belong to nobody: use serverDb() there. */
export function db() {
  if (!client && typeof window === "undefined") throw new Error("db() is only for the browser. Use serverDb() on the server.");
  return client ?? connect();
}

/** False until Google is switched on in Supabase, so people never land on a raw error page. */
export async function googleReady() {
  const [url, key] = project();
  const answer = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  return (await answer.json()).external?.google === true;
}
