import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage, { VOYAGE_STATUS } from "@/models/Voyage";
import Vessel from "@/models/Vessel"; // registers model for populate
import { toVoyageRows } from "@/lib/voyageView";
import { buildDraftFields } from "@/lib/pipeline/draft";
import { PipelineError } from "@/lib/pipeline/context";
import { nextVoyageNo } from "@/lib/voyageNo";
import { logAudit } from "@/lib/audit";

// Friendly filter names used by the UI chips
const STATUS_ALIAS = {
  InTransit: ["Active", "ReplanProposed"],
  Drafts: ["Draft", "Optimized"],
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- GET: list voyages (Planner = own, Admin = all) ---------- */
export async function GET(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    await connectDB();
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "20", 10) || 20));

    const base = user.role === "Admin" ? {} : { createdBy: new mongoose.Types.ObjectId(user.id) };
    const filter = { ...base };

    const statusParam = sp.get("status");
    if (statusParam) {
      const list = statusParam
        .split(",")
        .flatMap((s) => STATUS_ALIAS[s.trim()] || [s.trim()])
        .filter((s) => VOYAGE_STATUS.includes(s));
      if (list.length) filter.status = { $in: list };
    }

    const q = sp.get("q")?.trim();
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ voyageNo: rx }, { title: rx }, { origin: rx }, { destination: rx }];
    }

    const [items, total, byStatus] = await Promise.all([
      Voyage.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("vessel", "name")
        .lean(),
      Voyage.countDocuments(filter),
      Voyage.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);

    const c = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
    const counts = {
      all: byStatus.reduce((sum, s) => sum + s.n, 0),
      Drafts: (c.Draft || 0) + (c.Optimized || 0),
      Submitted: c.Submitted || 0,
      Approved: c.Approved || 0,
      Rejected: c.Rejected || 0,
      InTransit: (c.Active || 0) + (c.ReplanProposed || 0),
      Completed: c.Completed || 0,
      Cancelled: c.Cancelled || 0,
    };

    return NextResponse.json({
      voyages: await toVoyageRows(items),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      counts,
    });
  } catch (err) {
    console.error("List voyages failed:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

/* ---------- POST: create a draft (first "Save draft") ---------- */
export async function POST(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "Send the voyage as JSON" }, { status: 400 });

    const { fields, warnings } = await buildDraftFields(body); // re-runs step 5 on the server
    const voyageNo = await nextVoyageNo();

    const voyage = await Voyage.create({
      ...fields,
      voyageNo,
      status: "Draft",
      createdBy: user.id,
      statusHistory: [{ from: null, to: "Draft", by: user.id, role: user.role, comment: "Created as draft", at: new Date() }],
    });

    await logAudit({ user, action: "VOYAGE_DRAFT_CREATED", entityType: "Voyage", entityId: voyage._id, details: { voyageNo } });

    return NextResponse.json(
      { voyage: { _id: voyage._id, voyageNo, status: voyage.status, updatedAt: voyage.updatedAt }, warnings },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof PipelineError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err?.name === "ValidationError") {
      return NextResponse.json({ error: "Some draft fields are invalid. Check the form." }, { status: 400 });
    }
    console.error("Create draft failed:", err);
    return NextResponse.json({ error: "Couldn't save the draft. Try again." }, { status: 500 });
  }
}