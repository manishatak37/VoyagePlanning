import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Vessel from "@/models/Vessel";

export async function GET() {
  try {
    const { error } = await requireRole("Planner", "Admin");
    if (error) return error;

    await connectDB();
    const vessels = await Vessel.find({ isActive: true })
      .select("name imo type dwt draftM speedKnots fuelPerDayTons maxSafeWaveM status")
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({ vessels });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}