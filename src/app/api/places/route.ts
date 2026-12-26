import type { NextRequest } from "next/server";
import { searchPlaces } from "@/lib/place-search";
import { placeQuerySchema } from "@/lib/schemas";

/** GET /api/places?q=laxmi, or with &kind=area for areas only. */
export function GET(request: NextRequest) {
  const query = placeQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) return Response.json({ error: "Use q (up to 80 letters), and kind=area for areas only." }, { status: 400 });
  return Response.json(searchPlaces(query.data.q, query.data.kind), { headers: { "cache-control": "public, max-age=3600" } });
}
