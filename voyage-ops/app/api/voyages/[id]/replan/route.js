import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import Node from "@/models/Node";
import { activeDisruptionsFor } from "@/lib/disruptions";
import { notifyOtherSide } from "@/lib/notify";
import { logAudit } from "@/lib/audit";
import { pendingReplan, defaultShipIndex, startTimeFor, checkPositions, replanInput, findReplanRoutes, recheckRoute } from "@/lib/replan";

export const maxDuration = 120; // 4 pipeline stages in one call

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });
const isPipelineError = (e) => e?.name === "PipelineError"; // ingest and context each have their own class

async function loadVoyage(id, user) {
  if (!mongoose.isValidObjectId(id)) return { err: bad("Invalid voyage id") };
  await connectDB();
  const v = await Voyage.findById(id).lean();
  if (!v) return { err: bad("Voyage not found", 404) };
  if (user.role === "Planner" && String(v.createdBy) !== user.id) return { err: bad("You can only replan your own voyages", 403) };
  if (!v.activeRoute?.schedule?.length) return { err: bad("This voyage has no active route", 422) };
  return { v };
}

/* GET: points for the dropdowns + context */
export async function GET(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    const { id } = await params;
    const { v, err } = await loadVoyage(id, user);
    if (err) return err;

    const s = v.activeRoute.schedule;
    const closed = new Set(
      (await Node.find({ code: { $in: s.map((x) => x.node) }, status: "closed" }).select("code").lean()).map((n) => n.code)
    );

    return NextResponse.json({
      voyage: {
        _id: String(v._id),
        voyageNo: v.voyageNo,
        status: v.status,
        destination: s[s.length - 1].name,
        oldBerthEta: v.activeRoute.berthEta,
        oldCostUsd: v.activeRoute.totalCostUsd,
        oldLabels: v.activeRoute.labels,
      },
      stops: s.map((x) => ({ code: x.node, name: x.name, kind: x.kind, eta: x.eta, closed: closed.has(x.node) })),
      defaultShipIdx: defaultShipIndex(s),
      disruptions: await activeDisruptionsFor(v._id),
      pending: pendingReplan(v),
    });
  } catch (e) {
    console.error("Replan load failed:", e);
    return bad("Couldn't load the voyage", 500);
  }
}

/* POST: find new routes */
export async function POST(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    const { id } = await params;
    const { v, err } = await loadVoyage(id, user);
    if (err) return err;
    if (v.status !== "Active") return bad(v.status === "ReplanProposed" ? "A replan is already waiting for approval." : "Only voyages in transit can be replanned.", 409);

    const body = await req.json().catch(() => ({}));
    const pos = await checkPositions(v, body.shipAt, body.from);
    if (pos.error) return bad(pos.error);

    const startAt = startTimeFor(pos.schedule, pos.shipIdx, pos.fromIdx);
    const result = await findReplanRoutes(replanInput(v, body.from, startAt));
    if (!result.options.length) return bad("No safe route found from this point. Try a different point.", 422);

    return NextResponse.json({ startAt, ...result });
  } catch (e) {
    if (isPipelineError(e)) return bad(e.message, e.status);
    console.error("Replan routes failed:", e);
    return bad("Couldn't find new routes. Try again.", 500);
  }
}

/* PUT: submit the chosen route for approval */
export async function PUT(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    const { id } = await params;
    const { v, err } = await loadVoyage(id, user);
    if (err) return err;
    if (v.status !== "Active") return bad(v.status === "ReplanProposed" ? "A replan is already waiting for approval." : "Only voyages in transit can be replanned.", 409);

    const body = await req.json().catch(() => ({}));
    const reason = String(body.reason || "").trim().slice(0, 1000);
    if (reason.length < 10) return bad("Write a reason of at least 10 characters.");
    if (!Array.isArray(body.path) || body.path.length < 2 || body.path[0] !== body.from) return bad("Pick one of the new routes.");

    const pos = await checkPositions(v, body.shipAt, body.from);
    if (pos.error) return bad(pos.error);

    const startAt = startTimeFor(pos.schedule, pos.shipIdx, pos.fromIdx);
    const chosen = await recheckRoute(replanInput(v, body.from, startAt), body.labels || [], body.path.map(String));
    if (!chosen) return bad("That route is no longer possible. Find routes again.", 409);

    const disruptions = (await activeDisruptionsFor(v._id)).map((d) => d.title);
    const now = new Date();
    const round = (v.replans?.length || 0) + 1;
    const s = pos.schedule;
    const fromName = s[pos.fromIdx].name;
    const routeText = `${chosen.labels.join(" · ")}${chosen.canalsUsed?.length ? ` via ${chosen.canalsUsed.join(", ")}` : ""}`;

    const updated = await Voyage.findOneAndUpdate(
      { _id: v._id, status: "Active" },
      {
        $set: { status: "ReplanProposed" },
        $push: {
          replans: {
            round,
            status: "Pending",
            shipAt: { code: s[pos.shipIdx].node, name: s[pos.shipIdx].name },
            from: { code: s[pos.fromIdx].node, name: fromName },
            startAt,
            reason,
            disruptions,
            selected: chosen,
            oldBerthEta: v.activeRoute.berthEta,
            oldCostUsd: v.activeRoute.totalCostUsd,
            requestedBy: user.id,
            requestedAt: now,
          },
          statusHistory: { from: "Active", to: "ReplanProposed", by: user.id, role: user.role, comment: `Replan ${round} from ${fromName}: ${reason}`, at: now },
        },
      },
      { new: true }
    )
      .select("voyageNo createdBy")
      .lean();
    if (!updated) return bad("This voyage was just changed. Refresh the page.", 409);

    await logAudit({ user, action: "REPLAN_SUBMITTED", entityType: "Voyage", entityId: updated._id, details: { voyageNo: updated.voyageNo, round } });

    // In-app alert + email to all Admins
    await notifyOtherSide({
      actor: user,
      voyage: updated,
      type: "ApprovalRequest",
      severity: "Medium",
      message: `${updated.voyageNo} replan submitted (from ${fromName}, ${chosen.labels.join(" · ")}).`,
      email: {
        subject: `[Voyage Ops] ${updated.voyageNo} replan needs approval`,
        lines: [
          `A replan was submitted for ${updated.voyageNo}.`,
          `New route from ${fromName}: ${routeText}.`,
          disruptions.length ? `Linked disruption: ${disruptions.join(", ")}.` : null,
          `Reason: ${reason}`,
        ].filter(Boolean),
        linkText: "Review replan",
      },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isPipelineError(e)) return bad(e.message, e.status);
    console.error("Replan submit failed:", e);
    return bad("Couldn't submit the replan. Try again.", 500);
  }
}