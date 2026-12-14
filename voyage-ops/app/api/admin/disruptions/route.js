import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Disruption from "@/models/Disruption";
import { validateDisruption, findAffected, applyDisruption, notifyAffected, resolveExpiredDisruptions } from "@/lib/disruptions";
import { logAudit } from "@/lib/audit";

const summarize = (affected = []) => affected.reduce((acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }), {});

export async function GET(req) {
  try {
    const { error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();
    await resolveExpiredDisruptions();

    const status = new URL(req.url).searchParams.get("status") === "Resolved" ? "Resolved" : "Active";
    const [list, active, resolved] = await Promise.all([
      Disruption.find({ status }).sort(status === "Active" ? { severity: -1, createdAt: -1 } : { resolvedAt: -1 }).limit(100).lean(),
      Disruption.countDocuments({ status: "Active" }),
      Disruption.countDocuments({ status: "Resolved" }),
    ]);

    return NextResponse.json({
      counts: { Active: active, Resolved: resolved },
      rows: list.map((d) => ({
        _id: String(d._id),
        title: d.title,
        type: d.type,
        severity: d.severity,
        message: d.message,
        validFrom: d.validFrom,
        validTo: d.validTo,
        resolvedAt: d.resolvedAt,
        targets: (d.targets || []).map((t) => t.name),
        affectedCount: d.affected?.length || 0,
        affectedByStatus: summarize(d.affected),
      })),
    });
  } catch (err) {
    console.error("Disruption list failed:", err);
    return NextResponse.json({ error: "Couldn't load disruptions" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await requireRole("Admin");
    if (error) return error;
    await connectDB();

    const preview = new URL(req.url).searchParams.get("preview") === "true";
    const body = await req.json().catch(() => ({}));
    const { errors, data } = await validateDisruption(body);
    if (Object.keys(errors).length) return NextResponse.json({ error: "Fix the highlighted fields", fields: errors }, { status: 400 });

    const affected = await findAffected(data);
    const view = affected.map((a) => ({ voyage: String(a.voyage), voyageNo: a.voyageNo, status: a.status, reason: a.reason }));
    if (preview) return NextResponse.json({ affected: view });

    const applied = await applyDisruption(data, user);
    const doc = await Disruption.create({ ...data, ...applied, createdBy: user.id, affected });

    await notifyAffected(doc, affected, "created");
    await logAudit({
      user,
      action: "DISRUPTION_CREATED",
      entityType: "Disruption",
      entityId: doc._id,
      details: { title: doc.title, type: doc.type, affected: affected.length },
    });

    return NextResponse.json({ disruption: { _id: String(doc._id), title: doc.title }, affected: view });
  } catch (err) {
    console.error("Create disruption failed:", err);
    return NextResponse.json({ error: "Couldn't create the disruption" }, { status: 500 });
  }
}