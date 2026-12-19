import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Node from "@/models/Node";
import { validateNode } from "@/lib/masterData";
import { logAudit } from "@/lib/audit";

export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await connectDB();

    const types = Node.schema.path("type")?.enumValues || ["port", "waypoint", "chokepoint"];
    const { errors, data } = validateNode(await req.json().catch(() => ({})), { types, isNew: false });
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });

    const update = { $set: data };
    if (data.type !== "port") update.$unset = { port: "" };
    if (!data.closedReason) {
      delete data.closedReason;
      update.$unset = { ...(update.$unset || {}), closedReason: "" };
    }

    const n = await Node.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!n) return NextResponse.json({ error: "Point not found" }, { status: 404 });
    await logAudit({ user, action: "NODE_UPDATED", entityType: "Node", entityId: n._id, details: { code: n.code } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update node failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't save the point" }, { status: 500 });
  }
}