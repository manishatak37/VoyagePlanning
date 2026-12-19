import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import Alert from "@/models/Alert";
import "@/models/Node";
import { mergeActiveRoute } from "@/lib/replan";
import { notifyOtherSide } from "@/lib/notify";
import { logAudit } from "@/lib/audit";

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

export async function POST(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid voyage id");

    const body = await req.json().catch(() => ({}));
    const outcome = body.outcome;
    const comment = String(body.comment || "").trim().slice(0, 1000);
    if (!["Approved", "Rejected"].includes(outcome)) return bad("Choose Approve or Reject");
    if (outcome === "Rejected" && comment.length < 10) return bad("Add a comment of at least 10 characters so the Planner knows why.");

    await connectDB();
    const v = await Voyage.findById(id).lean();
    if (!v) return bad("Voyage not found", 404);
    if (v.status !== "ReplanProposed") return bad("There is no replan waiting on this voyage.", 409);

    const idx = (v.replans || []).map((r) => r.status).lastIndexOf("Pending");
    if (idx < 0) return bad("There is no replan waiting on this voyage.", 409);
    const rp = v.replans[idx];
    const now = new Date();

    const $set = {
      status: "Active",
      [`replans.${idx}.status`]: outcome,
      [`replans.${idx}.review`]: { outcome, by: user.id, at: now, comment },
    };

    if (outcome === "Approved") {
      const fromIdx = v.activeRoute.schedule.findIndex((s) => s.node === rp.from.code);
      if (fromIdx < 0) return bad("The replan point is no longer on the active route.", 409);
      $set.activeRoute = await mergeActiveRoute(v.activeRoute, fromIdx, rp.selected, new Date(rp.startAt), {
        by: user.id,
        reason: `Replanned from ${rp.from.name}: ${rp.reason.slice(0, 80)}`,
      });
    }

    const updated = await Voyage.findOneAndUpdate(
      { _id: id, status: "ReplanProposed" },
      {
        $set,
        $push: {
          statusHistory: {
            from: "ReplanProposed",
            to: "Active",
            by: user.id,
            role: user.role,
            comment: outcome === "Approved" ? `Replan ${rp.round} approved${comment ? `: ${comment}` : ""}` : `Replan ${rp.round} rejected: ${comment}`,
            at: now,
          },
        },
      },
      { new: true }
    )
      .select("voyageNo createdBy activeRoute.berthEta")
      .lean();
    if (!updated) return bad("Someone else just reviewed this replan. Refresh the page.", 409);

    await logAudit({
      user,
      action: outcome === "Approved" ? "REPLAN_APPROVED" : "REPLAN_REJECTED",
      entityType: "Voyage",
      entityId: updated._id,
      details: { voyageNo: updated.voyageNo, round: rp.round, comment },
    });
    await notifyOtherSide({
      email: {
        subject: `[Voyage Ops] ${updated.voyageNo} replan ${outcome === "Approved" ? "approved" : "rejected"}`,
        lines: [
          outcome === "Approved"
            ? `The replan for ${updated.voyageNo} was approved. The ship now follows the new route.`
            : `The replan for ${updated.voyageNo} was rejected. The current route stays.`,
          comment ? `Comment: "${comment}"` : null,
        ].filter(Boolean),
        linkText: "Open voyage",
      },
      actor: user,
      voyage: updated,
      type: "ApprovalDecision",
      severity: outcome === "Approved" ? "Low" : "Medium",
      message:
        outcome === "Approved"
          ? `${updated.voyageNo} replan approved. New arrival ${new Date(updated.activeRoute.berthEta).toUTCString().slice(5, 16)}.`
          : `${updated.voyageNo} replan rejected: ${comment}. The current route stays.`,
    });
    await Alert.updateMany({ voyage: updated._id, type: "ApprovalRequest" }, { $set: { read: true } }).catch(() => { });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Replan review failed:", e);
    return bad("Couldn't save the review. Try again.", 500);
  }
}