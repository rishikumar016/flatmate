// A small local Postgres with the database files in it, for tests.
// The auth, storage and realtime parts are stand-ins for what Supabase provides.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export const personId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
export type Row = Record<string, unknown>;

export async function localDatabase(files = ["./schema.sql", "./002-delhi-ncr.sql"]) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    grant usage on schema public, auth, storage to anon, authenticated;
    -- The old Supabase default gave everyone everything, so test against the worst case.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text, primary key (bucket_id, name));
    create function storage.foldername(name text) returns text[] language sql immutable
      as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    create publication supabase_realtime;
  `);
  for (const file of files) await db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
  for (const n of [1, 2, 3, 4, 5]) await db.query("insert into auth.users values ($1, 'secret@example.com')", [personId(n)]);

  /** Runs one statement as a logged-in person (or a logged-out visitor when null). */
  const as = (user: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await tx.query<Row>(sql, params)).rows;
    });
  return { db, as };
}
