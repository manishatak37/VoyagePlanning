import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import User from "@/models/User";
import { hashPassword, checkPassword, passwordProblem } from "@/lib/password";
import { logAudit } from "@/lib/audit";

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

export async function GET() {
  const { user, error } = await requireRole("Planner", "Admin");
  if (error) return error;
  await connectDB();
  const u = await User.findById(user.id).select("name email role createdAt lastLoginAt").lean();
  if (!u) return bad("User not found", 404);
  return NextResponse.json({ user: { ...u, _id: String(u._id) } });
}

/* PATCH { name }  or  { currentPassword, newPassword } */
export async function PATCH(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    await connectDB();

    // Change name
    if (body.name !== undefined) {
      const name = String(body.name).trim().slice(0, 80);
      if (name.length < 2) return bad("Name must be at least 2 characters");
      await User.updateOne({ _id: user.id }, { $set: { name } });
      return NextResponse.json({ ok: true, name });
    }

    // Change password
    if (body.newPassword !== undefined) {
      const problem = passwordProblem(body.newPassword);
      if (problem) return bad(problem);
      const u = await User.findById(user.id).select("+password");
      if (!u || !(await checkPassword(String(body.currentPassword || ""), u.password))) return bad("Current password is wrong");
      u.password = await hashPassword(body.newPassword);
      await u.save();
      await logAudit({ user, action: "PASSWORD_CHANGED", entityType: "User", entityId: u._id });
      return NextResponse.json({ ok: true });
    }

    return bad("Nothing to update");
  } catch (err) {
    console.error("Profile update failed:", err);
    return bad("Couldn't save. Try again.", 500);
  }
}