# Nazdeek

A website for finding a room or a roommate near an office or metro station in Delhi NCR. The name is temporary.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | What it does |
|---|---|
| `npm test` | Tests search, prices, forms, saved data and the privacy rules |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code quality |
| `npm run build` | Makes the production version |

## What it is built with

- Next.js and TypeScript.
- shadcn/ui on Base UI and Tailwind CSS: the design system. Colours, corners and spacing are in `src/app/tokens.css`, and page layouts in `src/app/globals.css`. Add a component with `npx shadcn add <name>`, then match its size to the others.
- TanStack Query: every request, with its loading, error and refresh rules.
- React Hook Form with Zod: every form and its checks.

## Where things are

- `src/proxy.ts`: runs before every page. Renews the login and sends people to the right page.
- `src/app/auth/callback/route.ts`: the last step of the Google login.
- `src/app/(member)/layout.tsx`: checks who is asking, then loads everything the member pages share, all at the same time.
- `src/lib/server.ts`: Supabase on the server, as the person who asked. `src/lib/supabase.ts` is the browser's connection.
- `src/lib/api.ts`: every request to Supabase.
- `src/lib/queries.ts`: the TanStack queries and mutations around those requests, and live chat messages.
- `src/lib/schemas.ts`: the Zod rules for every form and for the place search API.
- `src/lib/search-url.ts`: keeps the room search and every filter in the page address.
- `src/lib/use-account.ts`: who is logged in, and the rooms and chats the pages use.
- `src/components/ui`: the shadcn components. `src/components`: our own, made from them.
- `src/lib/rooms.ts`: search, distance and price rules.
- `src/app/api/places`: the place search API, `/api/places?q=laxmi`. It needs no key and has no limits.
- `src/lib/places.json`, `src/lib/metros.json`: areas, workplaces and metro stations from OpenStreetMap (credit required, Open Database License). `node scripts/update-places.mjs` downloads fresh ones.
- `src/app`: the pages.
- `supabase/schema.sql`: the whole database with its privacy rules. Run it once in Supabase > SQL Editor.
- `supabase/002-delhi-ncr.sql`: the second update, run once after `schema.sql`.
- `supabase/local-server.ts`: a pretend Supabase for tests (`npm run fake-supabase`). It has no live messages.
- `.env.local`: the project URL and publishable key. Never put a secret key or password there.

## Before real people use it

- Check login, photos and live messages on the real project with two accounts.
- Write the terms and privacy policy pages.
- Reports are saved in the `reports` table, but nobody is told about them. Someone has to look there.
