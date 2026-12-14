import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Node from "@/models/Node";
import Edge from "@/models/Edge";

// Things the Admin can close + points to show on the area map
export async function GET() {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();

    const [nodes, edges] = await Promise.all([
      Node.find({}).select("code name type status location").lean(),
      Edge.find({ type: { $in: ["canal", "strait"] } }).select("from to name type active").lean(),
    ]);

    const points = nodes
      .filter((n) => n.location?.coordinates?.length === 2)
      .map((n) => ({ code: n.code, name: n.name, type: n.type, status: n.status, lat: n.location.coordinates[1], lng: n.location.coordinates[0] }));

    return NextResponse.json({
      points,
      closable: {
        lanes: edges.map((e) => ({ from: e.from, to: e.to, name: e.name || `${e.from} – ${e.to}`, type: e.type, active: e.active !== false })),
        chokepoints: points.filter((p) => p.type === "chokepoint"),
        ports: points.filter((p) => p.type === "port"),
      },
    });
  } catch (err) {
    console.error("Disruption options failed:", err);
    return NextResponse.json({ error: "Couldn't load options" }, { status: 500 });
  }
}