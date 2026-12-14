import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import User from "@/models/User";
import { hashPassword, passwordProblem } from "@/lib/password";
import { logAudit } from "@/lib/audit";

const ROLES = ["Planner", "Admin"];
const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

/* PATCH { name?, role?, isActive?, password? } */
export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid user id");
    const b = await req.json().catch(() => ({}));

    await connectDB();
    const target = await User.findById(id).select("+password");
    if (!target) return bad("User not found", 404);

    const isSelf = String(target._id) === user.id;
    const losingAdmin = target.role === "Admin" && ((b.role && b.role !== "Admin") || b.isActive === false);

    // Safety rules
    if (isSelf && b.isActive === false) return bad("You can't deactivate your own account");
    if (isSelf && b.role && b.role !== "Admin") return bad("You can't remove your own Admin role");
    if (losingAdmin) {
      const otherAdmins = await User.countDocuments({ _id: { $ne: target._id }, role: "Admin", isActive: { $ne: false } });
      if (!otherAdmins) return bad("There must always be at least one active Admin");
    }

    const changes = [];
    if (b.name !== undefined) {
      const name = String(b.name).trim().slice(0, 80);
      if (name.length < 2) return bad("Name must be at least 2 characters");
      target.name = name;
      changes.push("name");
    }
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) return bad("Choose Planner or Admin");
      target.role = b.role;
      changes.push("role");
    }
    if (b.isActive !== undefined) {
      target.isActive = !!b.isActive;
      changes.push(b.isActive ? "activated" : "deactivated");
    }
    if (b.password) {
      const pp = passwordProblem(b.password);
      if (pp) return bad(pp);
      target.password = await hashPassword(b.password);
      changes.push("password reset");
    }
    if (!changes.length) return bad("Nothing to update");

    await target.save();
    await logAudit({ user, action: "USER_UPDATED", entityType: "User", entityId: target._id, details: { email: target.email, changes } });

    return NextResponse.json({
      user: { _id: String(target._id), name: target.name, email: target.email, role: target.role, isActive: target.isActive !== false },
    });
  } catch (err) {
    console.error("Update user failed:", err);
    return bad("Couldn't update the user", 500);
  }
}