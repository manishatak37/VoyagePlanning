import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import "@/models/Node";
import { pickSelectedRoute } from "@/lib/voyageView";
import { buildActiveRoute } from "@/lib/activeRoute";
import { notifyOtherSide } from "@/lib/notify";
import { logAudit } from "@/lib/audit";

const HOUR = 3600000;
const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

export async function POST(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid voyage id");

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    if (!["start", "complete"].includes(action)) return bad("Unknown action");

    const at = body.at ? new Date(body.at) : new Date();
    if (isNaN(at.getTime())) return bad("Invalid date and time");
    if (at.getTime() > Date.now() + 5 * 60000) return bad("The time can't be in the future.");

    await connectDB();
    const v = await Voyage.findById(id).lean();
    if (!v) return bad("Voyage not found", 404);
    if (user.role === "Planner" && String(v.createdBy) !== user.id) return bad("You can only update your own voyages", 403);

    const now = new Date();

    /* ---------- Start: Approved → Active ---------- */
    if (action === "start") {
      if (v.status !== "Approved") return bad(`Only approved voyages can be started (this one is ${v.status}).`, 409);
      if (at.getTime() < Date.now() - 7 * 24 * HOUR) return bad("Departure time can't be more than 7 days ago.");

      const route = pickSelectedRoute(v);
      if (!route?.path?.length) return bad("This voyage has no approved route.", 422);

      // Copy of the approved plan, SAME times as the plan (no shifting)
      const activeRoute = await buildActiveRoute(v, route, { departedAt: v.departureDate, by: user.id });

      const updated = await Voyage.findOneAndUpdate(
        { _id: id, status: "Approved" },
        {
          $set: { status: "Active", startedAt: at, activeRoute },
          $push: { statusHistory: { from: "Approved", to: "Active", by: user.id, role: user.role, comment: "Departed", at: now } },
        },
        { new: true }
      )
        .select("voyageNo status startedAt createdBy activeRoute.berthEta")
        .lean();
      if (!updated) return bad("This voyage was just changed. Refresh the page.", 409);

      await logAudit({ user, action: "VOYAGE_STARTED", entityType: "Voyage", entityId: updated._id, details: { voyageNo: updated.voyageNo, startedAt: at } });
      await notifyOtherSide({
        actor: user,
        voyage: updated,
        message: `${updated.voyageNo} departed. Planned at berth ${new Date(updated.activeRoute.berthEta).toUTCString().slice(5, 16)}.`,
      });

      return NextResponse.json({ voyage: updated });
    }

    /* ---------- Complete: Active → Completed (blocked during ReplanProposed) ---------- */
    if (v.status === "ReplanProposed") return bad("A replan is waiting for Admin approval. It must be approved or rejected first.", 409);
    if (v.status !== "Active") return bad(`Only voyages in transit can be completed (this one is ${v.status}).`, 409);
    if (v.startedAt && at <= new Date(v.startedAt)) return bad("Arrival must be after the departure time.");

    const plannedBerth = v.activeRoute?.berthEta || pickSelectedRoute(v)?.berthEta || null;
    const start = v.startedAt || v.departureDate;
    const delayHours = plannedBerth ? Math.round(((at - new Date(plannedBerth)) / HOUR) * 10) / 10 : null;
    const arrival = {
      plannedBerthEta: plannedBerth,
      actualAt: at,
      delayHours,
      plannedDays: plannedBerth ? Math.round(((new Date(plannedBerth) - new Date(v.departureDate)) / (24 * HOUR)) * 10) / 10 : null,
      actualDays: Math.round(((at - new Date(start)) / (24 * HOUR)) * 10) / 10,
    };
    const delayText =
      delayHours == null
        ? ""
        : Math.abs(delayHours) < 1
        ? " on time"
        : ` ${Math.abs(delayHours) >= 24 ? `${(Math.abs(delayHours) / 24).toFixed(1)} d` : `${Math.round(Math.abs(delayHours))} h`} ${delayHours > 0 ? "late" : "early"}`;

    const updated = await Voyage.findOneAndUpdate(
      { _id: id, status: "Active" },
      {
        $set: { status: "Completed", completedAt: at, arrival },
        $push: { statusHistory: { from: "Active", to: "Completed", by: user.id, role: user.role, comment: `Arrived${delayText}`, at: now } },
      },
      { new: true }
    )
      .select("voyageNo status completedAt createdBy arrival")
      .lean();
    if (!updated) return bad("This voyage was just changed. Refresh the page.", 409);

    await logAudit({ user, action: "VOYAGE_COMPLETED", entityType: "Voyage", entityId: updated._id, details: { voyageNo: updated.voyageNo, delayHours } });
    await notifyOtherSide({
      actor: user,
      voyage: updated,
      severity: delayHours > 24 ? "Medium" : "Low",
      message: `${updated.voyageNo} arrived${delayText}.`,
    });

    return NextResponse.json({ voyage: updated });
  } catch (err) {
    console.error("Status change failed:", err);
    return bad("Couldn't update the voyage. Try again.", 500);
  }
}