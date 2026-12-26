import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** The one connection to Supabase. The publishable key is safe in the browser: the database rules decide what each person sees. */
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Add the Supabase URL and publishable key to .env.local, then restart.");
  return (client ??= createClient(url, key, { auth: { flowType: "pkce" } }));
}

/** False until Google is switched on in Supabase, so people never land on a raw error page. */
export async function googleReady() {
  const answer = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" },
  });
  return (await answer.json()).external?.google === true;
}
