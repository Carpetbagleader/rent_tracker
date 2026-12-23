// Runs before every page request: refreshes the Supabase session cookie (Server Components
// can't write cookies) and sends signed-out visitors to /login. This is only the first gate:
// every page and Server Action also checks access itself (src/lib/data/portfolio.ts).
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { devLoginEmail } from "@/lib/auth/dev-login";
import { supabaseConfig } from "@/lib/supabase/config";

// /api/keep-awake checks its own secret (Vercel Cron has no sign-in cookie); its /status page
// is public and shows only run times.
const PUBLIC_PATHS = ["/login", "/auth/", "/api/keep-awake"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p));
  if (devLoginEmail()) return NextResponse.next();

  const config = supabaseConfig();
  if (!config) {
    // Not configured: nobody can sign in, so every private page goes to the login page,
    // which explains what's missing.
    return isPublic ? NextResponse.next() : NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  // Must run before deciding anything: it refreshes an expired access token.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && !isPublic) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    // Keep any refreshed/cleared cookies.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = {
  // Everything except static files and images.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
