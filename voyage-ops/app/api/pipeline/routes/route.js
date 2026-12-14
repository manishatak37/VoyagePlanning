import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { runRoutes } from "@/lib/pipeline/routes";
import { PipelineError } from "@/lib/pipeline/context";

export const maxDuration = 60;

export async function POST(req) {
  try {
    const { error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "Send the voyage setup as JSON" }, { status: 400 });

    const result = await runRoutes(body);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PipelineError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Route generation failed:", err);
    return NextResponse.json({ error: "Route generation failed. Try again." }, { status: 500 });
  }
}