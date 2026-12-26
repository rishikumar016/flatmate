import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getProfile } from "@/lib/api";
import { serverDb } from "@/lib/server";
import { isMemberPage, WANTED } from "@/lib/wanted";

/** The last step of the Google login: swaps the code for a login, then goes straight to the right page. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const flowId = searchParams.get("sb_flow_id");
  const supabase = await serverDb();
  const { data, error } = await supabase.auth.exchangeCodeForSession(searchParams.get("code") ?? "", flowId ? { flowId } : undefined);
  if (error) redirect(`/?${new URLSearchParams({ error: "login", error_description: error.message })}`);

  const jar = await cookies();
  const wanted = jar.get(WANTED)?.value ?? "";
  jar.delete(WANTED);
  // If the profile can't be read now, the next page tries again and explains.
  const user = await getProfile(supabase, data.user.id).catch(() => undefined);
  redirect(user === null ? "/welcome" : isMemberPage(wanted) ? wanted : "/rooms");
}
