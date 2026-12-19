import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Vessel, { DAILY_COST_BY_TYPE } from "@/models/Vessel";
import { validateVessel } from "@/lib/masterData";
import { logAudit } from "@/lib/audit";

export const vesselMeta = () => ({
  types: Vessel.schema.path("type")?.enumValues || [],
  statuses: Vessel.schema.path("status")?.enumValues || [],
  imoIsNumber: Vessel.schema.path("imo")?.instance === "Number",
  dailyCostByType: DAILY_COST_BY_TYPE || {},
});

export async function GET() {
  const { error } = await requireRole("Admin");
  if (error) return error;
  await connectDB();
  const vessels = await Vessel.find({}).sort({ name: 1 }).lean();
  return NextResponse.json({ vessels, meta: vesselMeta() });
}

export async function POST(req) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();
    const { errors, data } = validateVessel(await req.json().catch(() => ({})), vesselMeta());
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });
    if (await Vessel.exists({ imo: data.imo })) return NextResponse.json({ error: "A vessel with this IMO already exists", fields: { imo: "Already in use" } }, { status: 409 });

    const v = await Vessel.create(data);
    await logAudit({ user, action: "VESSEL_CREATED", entityType: "Vessel", entityId: v._id, details: { name: v.name } });
    return NextResponse.json({ vessel: v });
  } catch (err) {
    console.error("Create vessel failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't add the vessel" }, { status: 500 });
  }
}