import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Node from "@/models/Node";

export async function GET() {
  try {
    const { error } = await requireRole("Planner", "Admin");
    if (error) return error;

    await connectDB();
    const nodes = await Node.find({ type: "port" })
      .select("code name region status port.country port.unlocode")
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({
      ports: nodes.map((n) => ({
        code: n.code,
        name: n.name,
        country: n.port?.country || "",
        unlocode: n.port?.unlocode || "",
        region: n.region || "",
        status: n.status,
      })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}