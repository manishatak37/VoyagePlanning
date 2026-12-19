import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Node from "@/models/Node";
import Edge from "@/models/Edge";
import { validateNode, distanceNm } from "@/lib/masterData";
import { logAudit } from "@/lib/audit";

const nodeTypes = () => Node.schema.path("type")?.enumValues || ["port", "waypoint", "chokepoint"];

export async function GET() {
  const { error } = await requireRole("Admin");
  if (error) return error;
  await connectDB();
  const [nodes, edges] = await Promise.all([
    Node.find({}).select("code name type region status closedReason location port").sort({ type: 1, name: 1 }).lean(),
    Edge.find({}).select("from to").lean(),
  ]);
  const lanes = {};
  for (const e of edges) {
    lanes[e.from] = (lanes[e.from] || 0) + 1;
    lanes[e.to] = (lanes[e.to] || 0) + 1;
  }
  return NextResponse.json({
    meta: { types: nodeTypes() },
    nodes: nodes.map((n) => ({
      _id: String(n._id),
      code: n.code,
      name: n.name,
      type: n.type,
      region: n.region || "",
      status: n.status || "open",
      closedReason: n.closedReason || "",
      lat: n.location?.coordinates?.[1],
      lng: n.location?.coordinates?.[0],
      port: n.port || {},
      lanes: lanes[n.code] || 0,
    })),
  });
}

/* POST node fields + connectTo: ["CODE", …] → creates sea lanes to those points */
export async function POST(req) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();
    const body = await req.json().catch(() => ({}));
    const { errors, data } = validateNode(body, { types: nodeTypes(), isNew: true });
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });
    if (await Node.exists({ code: data.code })) return NextResponse.json({ error: "This code is already used", fields: { code: "Already in use" } }, { status: 409 });

    const node = await Node.create(data);

    // Connect to chosen neighbours
    const codes = (Array.isArray(body.connectTo) ? body.connectTo : []).map((c) => String(c).toUpperCase()).slice(0, 10);
    const others = codes.length ? await Node.find({ code: { $in: codes } }).select("code location").lean() : [];
    let made = 0;
    for (const o of others) {
      const exists = await Edge.exists({ $or: [{ from: node.code, to: o.code }, { from: o.code, to: node.code }] });
      if (exists) continue;
      await Edge.create({
        from: node.code,
        to: o.code,
        type: "sea",
        distanceNm: distanceNm(node.location.coordinates, o.location.coordinates),
        bidirectional: true,
        active: true,
      });
      made++;
    }

    await logAudit({ user, action: "NODE_CREATED", entityType: "Node", entityId: node._id, details: { code: node.code, lanes: made } });
    return NextResponse.json({ node: { code: node.code, name: node.name }, lanesCreated: made });
  } catch (err) {
    console.error("Create node failed:", err);
    return NextResponse.json({ error: err.message || "Couldn't add the point" }, { status: 500 });
  }
}