import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, project } from "@/lib/supabase";
import { isMemberPage, WANTED } from "@/lib/wanted";

/**
 * Runs before a page is sent. Renews the login when it is about to end, and sends people to the right page.
 * This is for speed and convenience only: pages check the login again, and the database rules protect the data.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const to = (path: string, query = "") => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = query;
    return url;
  };

  // Google sends people back to the front page with a code. The server swaps it for a login.
  if (pathname === "/" && searchParams.has("code")) return NextResponse.rewrite(to("/auth/callback", search));

  let response = NextResponse.next({ request });
  const supabase = createServerClient(...project(), {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        // The page needs the renewed login now, and the browser needs it next time.
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  // Supabase can't be reached, so nobody knows. The page explains it, instead of a surprise logout.
  if (error && isAuthRetryableFetchError(error)) return response;

  const send = (path: string) => {
    const redirect = NextResponse.redirect(to(path));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };
  if (data) return pathname === "/" ? send("/rooms") : response;
  if (pathname === "/") return response;
  const redirect = send("/");
  // Only a page someone opened: links are also fetched ahead of a click, and those aren't a wish to go there.
  if (isMemberPage(pathname) && request.headers.get("sec-fetch-dest") === "document")
    redirect.cookies.set(WANTED, pathname + search, { httpOnly: true, sameSite: "lax", secure: cookieOptions.secure, maxAge: 600, path: "/" });
  return redirect;
}

export const config = {
  matcher: ["/", "/welcome", "/rooms/:path*", "/chats/:path*", "/post/:path*", "/profile/:path*"],
};
