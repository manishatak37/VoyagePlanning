import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Edge from "@/models/Edge";
import { validateEdge } from "@/lib/masterData";
import { logAudit } from "@/lib/audit";

export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await connectDB();

    const types = Edge.schema.path("type")?.enumValues || ["sea", "canal", "strait"];
    const { errors, data } = validateEdge(await req.json().catch(() => ({})), { types, isNew: false });
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });

    const e = await Edge.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
    if (!e) return NextResponse.json({ error: "Lane not found" }, { status: 404 });
    await logAudit({ user, action: "LANE_UPDATED", entityType: "Edge", entityId: e._id, details: { from: e.from, to: e.to } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update lane failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't save the lane" }, { status: 500 });
  }
}