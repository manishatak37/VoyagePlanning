import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import User from "@/models/User";
import Node from "@/models/Node";
import "@/models/Vessel";

const toLatLng = (n) => {
  const c = n.location?.coordinates;
  if (Array.isArray(c) && c.length === 2) return { lat: c[1], lng: c[0] };
  if (n.lat != null && (n.lon ?? n.lng) != null) return { lat: n.lat, lng: n.lon ?? n.lng };
  return null;
};

export async function GET(req, { params }) {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid voyage id" }, { status: 400 });

    await connectDB();
    const v = await Voyage.findById(id)
      .populate({ path: "createdBy", select: "name email" })
      .populate({ path: "vessel" })
      .populate({ path: "origin", select: "name code location" })
      .populate({ path: "destination", select: "name code location" })
      .lean();
    if (!v) return NextResponse.json({ error: "Voyage not found" }, { status: 404 });

    // Nodes used by any route (for the map)
    const refs = new Set();
    for (const o of v.routeOptions || []) {
      (o.path || []).forEach((p) => refs.add(String(p)));
      (o.pointsToWatch || []).forEach((p) => p.ref && refs.add(String(p.ref)));
      (v.activeRoute?.path || []).forEach((p) => refs.add(String(p)));
      for (const rp of v.replans || []) (rp.selected?.path || []).forEach((p) => refs.add(String(p)));
    }
    const all = [...refs];
    const ids = all.filter((r) => mongoose.isValidObjectId(r));
    const codes = all.filter((r) => !mongoose.isValidObjectId(r));
    const nodeDocs = all.length
      ? await Node.find({ $or: [{ _id: { $in: ids } }, { code: { $in: codes } }] }).select("name code type location lat lon lng").lean()
      : [];

    const nodes = {};
    for (const n of nodeDocs) {
      const ll = toLatLng(n);
      if (!ll) continue;
      const info = { name: n.name, code: n.code, type: n.type, ...ll };
      nodes[String(n._id)] = info;
      if (n.code) nodes[n.code] = info;
    }

    // Reviewer names for the submission history
    const reviewerIds = [...new Set((v.submissions || []).map((s) => s.review?.by && String(s.review.by)).filter(Boolean))];
    const reviewers = reviewerIds.length ? await User.find({ _id: { $in: reviewerIds } }).select("name email").lean() : [];
    const nameOf = Object.fromEntries(reviewers.map((u) => [String(u._id), u.name || u.email]));

    return NextResponse.json({
      voyage: {
        ...v,
        planner: v.createdBy?.name || v.createdBy?.email || "—",
        submissions: (v.submissions || []).map((s) => ({ ...s, reviewerName: s.review?.by ? nameOf[String(s.review.by)] || "Admin" : null })),
      },
      nodes,
    });
  } catch (err) {
    console.error("Admin voyage failed:", err);
    return NextResponse.json({ error: "Couldn't load the voyage" }, { status: 500 });
  }
}