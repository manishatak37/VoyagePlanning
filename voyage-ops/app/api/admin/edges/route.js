import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Edge from "@/models/Edge";
import Node from "@/models/Node";
import { validateEdge } from "@/lib/masterData";
import { logAudit } from "@/lib/audit";

const edgeTypes = () => Edge.schema.path("type")?.enumValues || ["sea", "canal", "strait"];

export async function GET() {
  const { error } = await requireRole("Admin");
  if (error) return error;
  await connectDB();
  const edges = await Edge.find({}).sort({ from: 1, to: 1 }).lean();
  return NextResponse.json({ meta: { types: edgeTypes() }, edges: edges.map((e) => ({ ...e, _id: String(e._id), active: e.active !== false })) });
}

export async function POST(req) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();
    const { errors, data } = validateEdge(await req.json().catch(() => ({})), { types: edgeTypes(), isNew: true });
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });

    const found = await Node.countDocuments({ code: { $in: [data.from, data.to] } });
    if (found < 2) return NextResponse.json({ error: "Both points must exist" }, { status: 400 });
    if (await Edge.exists({ $or: [{ from: data.from, to: data.to }, { from: data.to, to: data.from }] }))
      return NextResponse.json({ error: "A lane between these two points already exists" }, { status: 409 });

    const e = await Edge.create(data);
    await logAudit({ user, action: "LANE_CREATED", entityType: "Edge", entityId: e._id, details: { from: e.from, to: e.to } });
    return NextResponse.json({ edge: e });
  } catch (err) {
    console.error("Create lane failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't add the lane" }, { status: 500 });
  }
}