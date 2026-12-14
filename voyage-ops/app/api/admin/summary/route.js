import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import AuditLog from "@/models/AuditLog";
import "@/models/User";
import "@/models/Vessel";
import "@/models/Node";
import { toQueueRow, POPULATE } from "@/lib/adminView";

const IN_TRANSIT = { $in: ["Active", "ReplanProposed"] }; // "Active" = In transit in the database
const PENDING = { $in: ["Submitted", "ReplanProposed"] }; // new submissions + replan requests

// Queue row; for a replan, show the PROPOSED route and when it was requested
function pendingRow(v) {
  const row = { ...toQueueRow(v), kind: v.status === "ReplanProposed" ? "Replan" : "New" };
  if (v.status !== "ReplanProposed") return row;
  const rp = [...(v.replans || [])].reverse().find((r) => r.status === "Pending");
  if (!rp?.selected) return row;
  return {
    ...row,
    routeLabels: rp.selected.labels || [],
    totalCostUsd: rp.selected.totalCostUsd,
    berthEta: rp.selected.berthEta,
    meetsDeadline: rp.selected.meetsDeadline,
    flags: rp.selected.flags || {},
    submittedAt: rp.requestedAt,
  };
}

export async function GET() {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();

    const since30 = new Date(Date.now() - 30 * 86400000);
    const [pending, approved, inTransit, rejected30, pendingList, transitList, activity] = await Promise.all([
      Voyage.countDocuments({ status: PENDING }),
      Voyage.countDocuments({ status: "Approved" }),
      Voyage.countDocuments({ status: IN_TRANSIT }),
      Voyage.countDocuments({ status: "Rejected", reviewedAt: { $gte: since30 } }),
      Voyage.find({ status: PENDING }).sort({ updatedAt: 1 }).limit(5).populate(POPULATE).lean(),
      Voyage.find({ status: IN_TRANSIT }).sort({ updatedAt: -1 }).limit(5).populate(POPULATE).lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(8).populate({ path: "user", select: "name email" }).lean(),
    ]);

    return NextResponse.json({
      counts: { pending, approved, inTransit, rejected30 },
      pending: pendingList.map(pendingRow),
      inTransit: transitList.map((v) => {
        // At sea: show the CURRENT route's arrival (activeRoute), not the original plan
        const row = toQueueRow(v);
        return v.activeRoute?.berthEta ? { ...row, berthEta: v.activeRoute.berthEta } : row;
      }),
      activity: activity.map((a) => ({
        _id: String(a._id),
        action: a.action,
        details: a.details || {},
        by: a.user?.name || a.user?.email || "System",
        at: a.createdAt,
      })),
    });
  } catch (err) {
    console.error("Admin summary failed:", err);
    return NextResponse.json({ error: "Couldn't load the dashboard" }, { status: 500 });
  }
}