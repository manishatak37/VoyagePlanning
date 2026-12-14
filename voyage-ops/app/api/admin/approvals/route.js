import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import User from "@/models/User";
import "@/models/Vessel";
import "@/models/Node";
import { toQueueRow, POPULATE } from "@/lib/adminView";

const PENDING = { $in: ["Submitted", "ReplanProposed"] }; // new submissions + replan requests

// Queue row; for a replan, show the PROPOSED route and when it was requested
function pendingRow(v) {
  const row = { ...toQueueRow(v), key: String(v._id), kind: v.status === "ReplanProposed" ? "Replan" : "New" };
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

export async function GET(req) {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();

    const tab = new URL(req.url).searchParams.get("tab") === "reviewed" ? "reviewed" : "pending";

    const [pendingCount, reviewedVoyages] = await Promise.all([
      Voyage.countDocuments({ status: PENDING }),
      Voyage.find({ $or: [{ "submissions.review.outcome": { $exists: true } }, { "replans.review.outcome": { $exists: true } }] })
        .sort({ updatedAt: -1 })
        .limit(100)
        .populate(POPULATE)
        .lean(),
    ]);

    /* Reviewed history: every reviewed submission round + every reviewed replan */
    const reviewedRows = [];
    for (const v of reviewedVoyages) {
      const base = toQueueRow(v);
      for (const s of v.submissions || []) {
        if (!s.review?.outcome) continue;
        reviewedRows.push({
          ...base,
          key: `${v._id}-s${s.round}`,
          kind: "New",
          round: s.round,
          submittedAt: s.submittedAt,
          routeLabels: s.routeSnapshot?.labels || base.routeLabels,
          totalCostUsd: s.routeSnapshot?.totalCostUsd ?? base.totalCostUsd,
          outcome: s.review.outcome,
          comment: s.review.comment || "",
          reviewedAt: s.review.at,
          reviewerId: s.review.by ? String(s.review.by) : null,
        });
      }
      for (const rp of v.replans || []) {
        if (!rp.review?.outcome) continue;
        reviewedRows.push({
          ...base,
          key: `${v._id}-r${rp.round}`,
          kind: "Replan",
          round: 1,
          submittedAt: rp.requestedAt,
          routeLabels: rp.selected?.labels || [],
          totalCostUsd: rp.selected?.totalCostUsd,
          berthEta: rp.selected?.berthEta,
          flags: rp.selected?.flags || {},
          outcome: rp.review.outcome,
          comment: rp.review.comment || "",
          reviewedAt: rp.review.at,
          reviewerId: rp.review.by ? String(rp.review.by) : null,
        });
      }
    }
    reviewedRows.sort((a, b) => new Date(b.reviewedAt) - new Date(a.reviewedAt));
    const reviewed = reviewedRows.slice(0, 50);

    // Reviewer names
    const ids = [...new Set(reviewed.map((r) => r.reviewerId).filter(Boolean))];
    const users = ids.length ? await User.find({ _id: { $in: ids } }).select("name email").lean() : [];
    const nameOf = Object.fromEntries(users.map((u) => [String(u._id), u.name || u.email]));
    reviewed.forEach((r) => (r.reviewer = nameOf[r.reviewerId] || "Admin"));

    let rows = reviewed;
    if (tab === "pending") {
      const list = await Voyage.find({ status: PENDING }).sort({ updatedAt: 1 }).populate(POPULATE).lean();
      rows = list.map(pendingRow);
    }

    return NextResponse.json({ tab, rows, counts: { pending: pendingCount, reviewed: reviewedRows.length } });
  } catch (err) {
    console.error("Approvals list failed:", err);
    return NextResponse.json({ error: "Couldn't load approvals" }, { status: 500 });
  }
}