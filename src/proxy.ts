import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "sva_session";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (!hasSessionCookie) {
    if (pathname.startsWith("/admin")) {
      return NextResponse.redirect(new URL("/login/admin", request.url));
    }
    if (pathname.startsWith("/teacher")) {
      return NextResponse.redirect(new URL("/login/teacher", request.url));
    }
    if (pathname.startsWith("/student")) {
      return NextResponse.redirect(new URL("/login/student", request.url));
    }
    if (pathname.startsWith("/change-password")) {
      return NextResponse.redirect(new URL("/login/student", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/teacher/:path*",
    "/student/:path*",
    "/change-password/:path*",
  ],
};
