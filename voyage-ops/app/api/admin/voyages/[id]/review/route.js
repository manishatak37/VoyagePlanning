import { NextResponse, after } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import User from "@/models/User";
import Alert from "@/models/Alert";
import { logAudit } from "@/lib/audit";
import { emailUsers } from "@/lib/email";

const OUTCOMES = ["Approved", "Rejected"];
const MIN_REJECT_COMMENT = 10;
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
    if (!OUTCOMES.includes(outcome)) return bad("Choose Approve or Reject");
    if (outcome === "Rejected" && comment.length < MIN_REJECT_COMMENT) {
      return bad(`Add a comment of at least ${MIN_REJECT_COMMENT} characters so the Planner knows what to fix.`);
    }

    await connectDB();
    const v = await Voyage.findById(id).select("voyageNo status submissions createdBy reviewedBy").lean();
    if (!v) return bad("Voyage not found", 404);
    if (v.status !== "Submitted") {
      const who = v.reviewedBy ? await User.findById(v.reviewedBy).select("name email").lean() : null;
      return bad(`This voyage is already ${v.status}${who ? ` (by ${who.name || who.email})` : ""}.`, 409);
    }

    const now = new Date();
    const idx = Math.max(0, (v.submissions?.length || 1) - 1);
    const $set = { status: outcome, reviewedBy: user.id, reviewedAt: now, adminComment: comment || null };
    if (v.submissions?.length) $set[`submissions.${idx}.review`] = { outcome, by: user.id, at: now, comment };

    const updated = await Voyage.findOneAndUpdate(
      { _id: id, status: "Submitted" }, // only if still pending (two Admins at once → first wins)
      {
        $set,
        $push: {
          statusHistory: { from: "Submitted", to: outcome, by: user.id, role: user.role, comment: comment || outcome, at: now },
        },
      },
      { new: true }
    )
      .select("voyageNo status reviewedAt adminComment createdBy")
      .lean();

    if (!updated) return bad("Someone else just reviewed this voyage. Refresh the page.", 409);

    await logAudit({
      user,
      action: outcome === "Approved" ? "VOYAGE_APPROVED" : "VOYAGE_REJECTED",
      entityType: "Voyage",
      entityId: updated._id,
      details: { voyageNo: updated.voyageNo, round: idx + 1, comment },
    });

    // Alerts: tell the Planner, close the Admin requests
    try {
      await Alert.create({
        voyage: updated._id,
        type: "ApprovalDecision",
        severity: outcome === "Approved" ? "Low" : "Medium",
        message:
          outcome === "Approved"
            ? `${updated.voyageNo} approved${comment ? `: ${comment}` : ""}`
            : `${updated.voyageNo} rejected: ${comment}`,
        forUser: updated.createdBy,
      });
      after(() =>
        emailUsers([updated.createdBy], {
          subject: `[Voyage Ops] ${updated.voyageNo} ${outcome === "Approved" ? "approved" : "rejected"}`,
          lines: [
            `${updated.voyageNo} was ${outcome === "Approved" ? "approved" : "rejected"} by an Admin.`,
            comment ? `Comment: "${comment}"` : null,
            outcome === "Approved" ? "You can now start the voyage." : "Please fix the plan and submit it again.",
          ].filter(Boolean),
          path: outcome === "Approved" ? `/planner/voyages/${updated._id}` : `/planner/voyages/new?draft=${updated._id}`,
          linkText: outcome === "Approved" ? "Open voyage" : "Fix and resubmit",
        })
      );
      await Alert.updateMany({ voyage: updated._id, type: "ApprovalRequest" }, { $set: { isRead: true } });
    } catch (e) {
      console.error("Review alerts failed:", e.message);
    }

    return NextResponse.json({ voyage: updated });
  } catch (err) {
    console.error("Review failed:", err);
    return bad("Couldn't save the review. Try again.", 500);
  }
}