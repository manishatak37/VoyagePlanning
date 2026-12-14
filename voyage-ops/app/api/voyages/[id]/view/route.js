import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import User from "@/models/User";
import Alert from "@/models/Alert";
import "@/models/Vessel";
import "@/models/Node";
import { pickSelectedRoute } from "@/lib/voyageView";
import { buildActiveRoute } from "@/lib/activeRoute";
import { activeDisruptionsFor } from "@/lib/disruptions";

export async function GET(req, { params }) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid voyage id" }, { status: 400 });

    await connectDB();
    const v = await Voyage.findById(id)
      .populate({ path: "vessel", select: "name type imo" })
      .populate({ path: "origin", select: "name code" })
      .populate({ path: "destination", select: "name code" })
      .lean();
    if (!v) return NextResponse.json({ error: "Voyage not found" }, { status: 404 });
    if (user.role === "Planner" && String(v.createdBy) !== user.id) {
      return NextResponse.json({ error: "You can only view your own voyages" }, { status: 403 });
    }

    const selected = pickSelectedRoute(v);

    // Not started yet → show the planned schedule from the selected route
    let schedule = v.activeRoute?.schedule || [];
    if (!schedule.length && selected?.path?.length) {
      schedule = (await buildActiveRoute(v, selected, { departedAt: v.departureDate })).schedule;
    }

    // Names for the history
    const ids = [...new Set((v.statusHistory || []).map((h) => h.by && String(h.by)).filter(Boolean))];
    const users = ids.length ? await User.find({ _id: { $in: ids } }).select("name email").lean() : [];
    const nameOf = Object.fromEntries(users.map((u) => [String(u._id), u.name || u.email]));
    const history = (v.statusHistory || []).map((h) => ({ ...h, byName: h.by ? nameOf[String(h.by)] || h.role || "—" : "System" }));

    const alerts = await Alert.find({ voyage: v._id, forUser: user.id }).sort({ createdAt: -1 }).limit(20).lean();

    return NextResponse.json({
      voyage: { ...v, routeOptions: undefined, selected },
      schedule,
      history,
      alerts,
      me: { role: user.role },
      disruptions: await activeDisruptionsFor(v._id),
    });
  } catch (err) {
    console.error("Voyage view failed:", err);
    return NextResponse.json({ error: "Couldn't load the voyage" }, { status: 500 });
  }
}