import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
const HOME = { Admin: "/admin", Planner: "/planner" };

export async function middleware(req) {
  const token = req.cookies.get("token")?.value; // same name as COOKIE_NAME
  let user = null;
  if (token) {
    try {
      user = (await jwtVerify(token, secret)).payload;
    } catch {}
  }

  // Not logged in → login
  if (!user) return NextResponse.redirect(new URL("/login", req.url));

  const path = req.nextUrl.pathname;
  const home = HOME[user.role] || "/login";

  // Each role only sees its own area
  if (path.startsWith("/admin") && user.role !== "Admin") return NextResponse.redirect(new URL(home, req.url));
  if (path.startsWith("/planner") && user.role !== "Planner") return NextResponse.redirect(new URL(home, req.url));

  return NextResponse.next();
}

export const config = {
  matcher: ["/planner/:path*", "/admin/:path*"],
};