import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const secret = new TextEncoder().encode(process.env.JWT_SECRET);

export async function middleware(req) {
  const token = req.cookies.get("token")?.value; // same name as COOKIE_NAME
  let user = null;
  if (token) {
    try { user = (await jwtVerify(token, secret)).payload; } catch {}
  }

  // Not logged in → go to login
  if (!user) return NextResponse.redirect(new URL("/login", req.url));

  // /admin pages only for Admin
  if (req.nextUrl.pathname.startsWith("/admin") && user.role !== "Admin")
    return NextResponse.redirect(new URL("/dashboard", req.url));

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};