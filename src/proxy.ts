import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refresh the Supabase session cookie on every request so server components
// always see a fresh auth state. Required by @supabase/ssr.
export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-account-return-path");
  if (request.nextUrl.pathname === "/account" || request.nextUrl.pathname.startsWith("/account/")) {
    requestHeaders.set("x-account-return-path", request.nextUrl.pathname + request.nextUrl.search);
  }
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return response;

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        const refreshedHeaders = new Headers(request.headers);
        refreshedHeaders.delete("x-account-return-path");
        const returnPath = requestHeaders.get("x-account-return-path");
        if (returnPath) refreshedHeaders.set("x-account-return-path", returnPath);
        response = NextResponse.next({ request: { headers: refreshedHeaders } });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: [
    // Skip Next.js internals and static assets.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
