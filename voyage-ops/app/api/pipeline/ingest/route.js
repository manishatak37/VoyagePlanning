import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { runIngest, PipelineError } from "@/lib/pipeline/ingest";

export const maxDuration = 60; // seconds (for hosting platforms that limit API time)

export async function POST(req) {
  try {
    const { error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "Send the voyage setup as JSON" }, { status: 400 });

    const result = await runIngest(body);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PipelineError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Ingest failed:", err);
    return NextResponse.json({ error: "Data ingestion failed. Try again." }, { status: 500 });
  }
}