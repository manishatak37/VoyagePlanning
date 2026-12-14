import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Disruption from "@/models/Disruption";
import Voyage from "@/models/Voyage";
import "@/models/User";
import { undoDisruption, notifyAffected } from "@/lib/disruptions";
import { loadNodeMap } from "@/lib/activeRoute";
import { logAudit } from "@/lib/audit";

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

export async function GET(req, { params }) {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid id");

    await connectDB();
    const d = await Disruption.findById(id)
      .populate({ path: "createdBy", select: "name email" })
      .populate({ path: "resolvedBy", select: "name email" })
      .lean();
    if (!d) return bad("Disruption not found", 404);

    // Current status of each affected voyage (it may have moved on)
    const now = await Voyage.find({ _id: { $in: (d.affected || []).map((a) => a.voyage) } }).select("status").lean();
    const statusNow = Object.fromEntries(now.map((v) => [String(v._id), v.status]));

    // Map markers for closed points / lanes
    const codes = (d.targets || []).flatMap((t) => (t.kind === "node" ? [t.code] : [t.from, t.to]));
    const nodes = await loadNodeMap(codes);
    const markers = (d.targets || []).flatMap((t) =>
      (t.kind === "node" ? [t.code] : [t.from, t.to])
        .map((c) => nodes[c])
        .filter(Boolean)
        .map((n) => ({ key: `${t.name}-${n.code}`, lat: n.lat, lng: n.lng, label: `${t.name} (closed)` }))
    );

    return NextResponse.json({
      disruption: {
        ...d,
        createdByName: d.createdBy?.name || d.createdBy?.email || "Admin",
        resolvedByName: d.resolvedBy?.name || d.resolvedBy?.email || (d.resolvedAt ? "System" : null),
        affected: (d.affected || []).map((a) => ({ ...a, statusNow: statusNow[String(a.voyage)] || a.status })),
      },
      markers,
    });
  } catch (err) {
    console.error("Disruption detail failed:", err);
    return bad("Couldn't load the disruption", 500);
  }
}

export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid id");

    const body = await req.json().catch(() => ({}));
    if (body.action !== "resolve") return bad("Unknown action");
    const note = String(body.note || "").trim().slice(0, 500);

    await connectDB();
    const d = await Disruption.findOneAndUpdate(
      { _id: id, status: "Active" },
      { $set: { status: "Resolved", resolvedAt: new Date(), resolvedBy: user.id, resolveNote: note || "Resolved by Admin" } },
      { new: true }
    ).lean();
    if (!d) return bad("This disruption is already resolved.", 409);

    await undoDisruption(d);
    await notifyAffected(d, d.affected, "resolved");
    await logAudit({ user, action: "DISRUPTION_RESOLVED", entityType: "Disruption", entityId: d._id, details: { title: d.title, note } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Resolve disruption failed:", err);
    return bad("Couldn't resolve the disruption", 500);
  }
}