import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import User from "@/models/User";
import Alert from "@/models/Alert";
import { readiness, routeName } from "@/lib/pipeline/tradeoffs";
import { logAudit } from "@/lib/audit";

const EDITABLE = ["Draft", "Rejected"];
const STALE_HOURS = 6;
const bad = (msg, status = 400, extra = {}) => NextResponse.json({ error: msg, ...extra }, { status });

export async function POST(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid voyage id");

    await connectDB();
    const v = await Voyage.findById(id).lean();
    if (!v) return bad("Voyage not found", 404);
    if (String(v.createdBy) !== user.id) return bad("You can only submit your own voyages", 403);
    if (!EDITABLE.includes(v.status)) return bad(`This voyage is already ${v.status}.`, 409);

    /* Readiness on the SAVED data (same checklist as the page) */
    const options = v.routeOptions || [];
    const selected = options.find((o) => String(o._id) === String(v.selectedRouteId)) || null;
    const check = readiness(v.decision, selected, options);
    if (!check.ready) {
      return bad("The voyage isn't ready to submit yet.", 422, { missing: check.items.filter((i) => !i.ok).map((i) => i.label) });
    }

    /* Routes must be recent */
    const ageHours = (Date.now() - new Date(selected.computedAt || 0).getTime()) / 3600000;
    if (ageHours > STALE_HOURS) {
      return bad(`These routes were calculated ${Math.round(ageHours)} hours ago. Recalculate (Cost & ETA) and save before submitting.`, 409);
    }

    /* Submit atomically (only if still editable) */
    const now = new Date();
    const round = (v.submissions?.length || 0) + 1;
    const updated = await Voyage.findOneAndUpdate(
      { _id: id, status: { $in: EDITABLE } },
      {
        $set: { status: "Submitted", submittedAt: now, reviewedBy: null, reviewedAt: null },
        $push: {
          submissions: {
            round,
            submittedAt: now,
            submittedBy: user.id,
            selectedRouteId: selected._id,
            routeSnapshot: {
              labels: selected.labels,
              path: selected.path,
              totalCostUsd: selected.totalCostUsd,
              durationHours: selected.durationHours,
              berthEta: selected.berthEta,
              co2Tons: selected.co2Tons,
            },
            decision: { ...v.decision, updatedAt: v.decision?.updatedAt || now },
          },
          statusHistory: {
            from: v.status,
            to: "Submitted",
            by: user.id,
            role: user.role,
            comment: round > 1 ? `Resubmitted (round ${round})` : "Submitted for approval",
            at: now,
          },
        },
      },
      { new: true }
    )
      .select("voyageNo status submittedAt updatedAt")
      .lean();

    if (!updated) return bad("This voyage was changed elsewhere. Refresh and try again.", 409);

    /* Audit + alert every Admin */
    await logAudit({
      user,
      action: "VOYAGE_SUBMITTED",
      entityType: "Voyage",
      entityId: updated._id,
      details: { voyageNo: updated.voyageNo, round, route: routeName(selected) },
    });

    const admins = await User.find({ role: "Admin", isActive: true }).select("_id").lean();
    if (admins.length) {
      await Alert.insertMany(
        admins.map((a) => ({
          voyage: updated._id,
          type: "ApprovalRequest",
          severity: "Medium",
          message: `${updated.voyageNo} submitted for approval (${routeName(selected)} route${round > 1 ? `, round ${round}` : ""})`,
          forUser: a._id,
        }))
      );
    }

    return NextResponse.json({ voyage: { ...updated, editable: false }, round });
  } catch (err) {
    console.error("Submit failed:", err);
    return bad("Couldn't submit the voyage. Try again.", 500);
  }
}