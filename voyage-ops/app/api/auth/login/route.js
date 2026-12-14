import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { signToken, COOKIE_NAME, cookieOptions } from "@/lib/auth";

export async function POST(req) {
  try {
    const { email, password } = await req.json();
    if (!email || !password)
      return NextResponse.json({ error: "Email and password required" }, { status: 400 });

    await connectDB();

    const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
    if (user.isActive === false) return NextResponse.json({ error: "Your account is turned off. Contact an Admin." }, { status: 403 });
    if (!user || !(await bcrypt.compare(password, user.password)))
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });

    const token = await signToken({
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    });
    const res = NextResponse.json({
      message: "Logged in",
      user: { id: user._id, name: user.name, email: user.email },
    });
    res.cookies.set(COOKIE_NAME, token, cookieOptions);
    return res;
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}