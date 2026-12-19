import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Vessel from "@/models/Vessel";
import { validateVessel } from "@/lib/masterData";
import { vesselMeta } from "../route";
import { logAudit } from "@/lib/audit";

export async function PATCH(req, { params }) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await connectDB();

    const { errors, data } = validateVessel(await req.json().catch(() => ({})), vesselMeta());
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });
    if (await Vessel.exists({ imo: data.imo, _id: { $ne: id } }))
      return NextResponse.json({ error: "Another vessel has this IMO", fields: { imo: "Already in use" } }, { status: 409 });

    const v = await Vessel.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).lean();
    if (!v) return NextResponse.json({ error: "Vessel not found" }, { status: 404 });
    await logAudit({ user, action: "VESSEL_UPDATED", entityType: "Vessel", entityId: v._id, details: { name: v.name } });
    return NextResponse.json({ vessel: v });
  } catch (err) {
    console.error("Update vessel failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't save the vessel" }, { status: 500 });
  }
}