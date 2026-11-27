import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (request.cookies.has("ph_at") || request.cookies.has("ph_rt")) return NextResponse.next();
  const signIn = new URL("/signin", request.url);
  signIn.searchParams.set("returnTo", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: [
    "/student/:path*",
    "/owner/:path*",
    "/admin/:path*",
    "/profile/:path*",
    "/notifications/:path*",
    "/onboarding/:path*",
  ],
};
