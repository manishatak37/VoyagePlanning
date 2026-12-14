import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import User from "@/models/User";
import { hashPassword, passwordProblem } from "@/lib/password";
import { logAudit } from "@/lib/audit";

const ROLES = ["Planner", "Admin"];
const bad = (msg, status = 400, fields) => NextResponse.json({ error: msg, fields }, { status });

export async function GET() {
  const { error } = await requireRole("Admin");
  if (error) return error;
  await connectDB();
  const users = await User.find({}).select("name email role isActive lastLoginAt createdAt").sort({ createdAt: -1 }).lean();
  return NextResponse.json({ users: users.map((u) => ({ ...u, _id: String(u._id), isActive: u.isActive !== false })) });
}

/* POST { name, email, role, password }  → Admin creates an account with a temporary password */
export async function POST(req) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const b = await req.json().catch(() => ({}));

    const fields = {};
    const name = String(b.name || "").trim().slice(0, 80);
    const email = String(b.email || "").trim().toLowerCase();
    if (name.length < 2) fields.name = "At least 2 characters";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter a valid email";
    if (!ROLES.includes(b.role)) fields.role = "Choose Planner or Admin";
    const pp = passwordProblem(b.password);
    if (pp) fields.password = pp;
    if (Object.keys(fields).length) return bad("Fix the highlighted fields", 400, fields);

    await connectDB();
    if (await User.exists({ email })) return bad("A user with this email already exists", 409, { email: "Already in use" });

    const created = await User.create({ name, email, role: b.role, password: await hashPassword(b.password), isActive: true });
    await logAudit({ user, action: "USER_CREATED", entityType: "User", entityId: created._id, details: { email, role: b.role } });

    return NextResponse.json({ user: { _id: String(created._id), name, email, role: b.role, isActive: true } });
  } catch (err) {
    console.error("Create user failed:", err);
    return bad("Couldn't create the user", 500);
  }
}