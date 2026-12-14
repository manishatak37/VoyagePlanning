import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { runCost } from "@/lib/pipeline/cost";
import { PipelineError } from "@/lib/pipeline/context";

export const maxDuration = 60;

export async function POST(req) {
  try {
    const { error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "Send the voyage setup and routes as JSON" }, { status: 400 });

    const result = await runCost(body);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PipelineError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Cost step failed:", err);
    return NextResponse.json({ error: "Cost & ETA failed. Try again." }, { status: 500 });
  }
}