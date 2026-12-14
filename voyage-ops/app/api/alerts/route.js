import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Alert from "@/models/Alert";
import "@/models/Voyage";

const PAGE = 30;

/*
  GET /api/alerts?countOnly=true      → { unreadCount }                 (TopBar badge)
  GET /api/alerts?before=<date>       → { alerts, unreadCount, hasMore } (newest first, 30 at a time)
*/
export async function GET(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    await connectDB();

    const params = new URL(req.url).searchParams;
    const mine = { forUser: user.id };
    const unreadCount = await Alert.countDocuments({ ...mine, isRead: false });
    if (params.get("countOnly") === "true") return NextResponse.json({ unreadCount });

    const before = params.get("before");
    const filter = before ? { ...mine, createdAt: { $lt: new Date(before) } } : mine;
    const list = await Alert.find(filter)
      .sort({ createdAt: -1 })
      .limit(PAGE + 1)
      .populate({ path: "voyage", select: "voyageNo status" })
      .lean();

    return NextResponse.json({
      unreadCount,
      hasMore: list.length > PAGE,
      alerts: list.slice(0, PAGE).map((a) => ({
        _id: String(a._id),
        type: a.type,
        severity: a.severity,
        message: a.message,
        isRead: a.isRead,
        createdAt: a.createdAt,
        voyageId: a.voyage?._id ? String(a.voyage._id) : null,
        voyageNo: a.voyage?.voyageNo || null,
      })),
    });
  } catch (err) {
    console.error("Alerts list failed:", err);
    return NextResponse.json({ error: "Couldn't load alerts" }, { status: 500 });
  }
}

/* POST /api/alerts  { action: "markAllRead" }  → called when the Alerts page opens */
export async function POST(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    if (body.action !== "markAllRead") return NextResponse.json({ error: "Unknown action" }, { status: 400 });

    await connectDB();
    await Alert.updateMany({ forUser: user.id, isRead: false }, { $set: { isRead: true } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Mark read failed:", err);
    return NextResponse.json({ error: "Couldn't update alerts" }, { status: 500 });
  }
}