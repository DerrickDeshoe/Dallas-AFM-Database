import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  // Allow the login page and auth API through without checks
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/admin/auth")) {
    return NextResponse.next();
  }

  // Accept a valid, signed session cookie (custom login form)
  const cookie = req.cookies.get(SESSION_COOKIE);
  if (await verifySessionValue(cookie?.value)) {
    return NextResponse.next();
  }

  // Fall back to HTTP Basic Auth (e.g. for API/CLI access)
  const auth = req.headers.get("authorization");
  if (auth) {
    const [type, encoded] = auth.split(" ");
    if (type === "Basic" && encoded) {
      const [user, pass] = Buffer.from(encoded, "base64").toString().split(":");
      const validUser = process.env.ADMIN_USERNAME ?? "admin";
      const validPass = process.env.ADMIN_PASSWORD ?? "church2024";
      if (user === validUser && pass === validPass) {
        return NextResponse.next();
      }
    }
  }

  // Redirect browser requests to the login page
  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
