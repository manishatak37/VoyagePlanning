import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import Vessel from "@/models/Vessel"; // registers model for populate
import Node from "@/models/Node";
import { buildDraftFields, toEditorPayload } from "@/lib/pipeline/draft";
import { PipelineError } from "@/lib/pipeline/context";
import { logAudit } from "@/lib/audit";
import { activeDisruptionsFor } from "@/lib/disruptions";

const EDITABLE = ["Draft", "Rejected"];
const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

// Load a voyage into the Plan Route page
export async function GET(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid voyage id");

    await connectDB();
    const v = await Voyage.findById(id).populate("vessel", "name type speedKnots fuelPerDayTons dailyCostUsd").lean();
    if (!v) return bad("Voyage not found", 404);

    const isOwner = String(v.createdBy) === user.id;
    if (user.role !== "Admin" && !isOwner) return bad("You can only open your own voyages", 403);

    const nodes = await Node.find({ code: { $in: [v.origin, v.destination] } }).select("code name").lean();
    const names = Object.fromEntries(nodes.map((n) => [n.code, n.name]));

    return NextResponse.json({
      voyage: {
        _id: v._id,
        voyageNo: v.voyageNo,
        status: v.status,
        updatedAt: v.updatedAt,
        adminComment: v.adminComment || "",
        editable: isOwner && EDITABLE.includes(v.status),
        disruptions: await activeDisruptionsFor(v._id),
      },
      editor: toEditorPayload(v, names),
    });
  } catch (err) {
    console.error("Load voyage failed:", err);
    return bad("Couldn't load the voyage. Try again.", 500);
  }
}

// Update a draft ("Save draft" after the first save)
export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return bad("Invalid voyage id");

    await connectDB();
    const existing = await Voyage.findById(id).select("createdBy status voyageNo").lean();
    if (!existing) return bad("Voyage not found", 404);
    if (String(existing.createdBy) !== user.id) return bad("You can only edit your own voyages", 403);
    if (!EDITABLE.includes(existing.status)) return bad(`This voyage is ${existing.status} and can't be edited.`, 409);

    const body = await req.json().catch(() => null);
    if (!body) return bad("Send the voyage as JSON");

    const { fields, warnings } = await buildDraftFields(body);

    const updated = await Voyage.findOneAndUpdate(
      { _id: id, status: { $in: EDITABLE } },
      { $set: fields },
      { new: true, runValidators: true }
    )
      .select("voyageNo status updatedAt")
      .lean();
    if (!updated) return bad("This voyage was changed elsewhere. Refresh and try again.", 409);

    await logAudit({ user, action: "VOYAGE_DRAFT_SAVED", entityType: "Voyage", entityId: updated._id, details: { voyageNo: updated.voyageNo } });

    return NextResponse.json({ voyage: updated, warnings });
  } catch (err) {
    if (err instanceof PipelineError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err?.name === "ValidationError") return bad("Some draft fields are invalid. Check the form.");
    console.error("Save draft failed:", err);
    return bad("Couldn't save the draft. Try again.", 500);
  }
}