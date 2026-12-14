import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import Alert from "@/models/Alert";
import "@/models/Vessel";
import "@/models/Node";
import { toVoyageRows } from "@/lib/voyageView";

export async function GET() {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    await connectDB();

    const mine = { createdBy: user.id };

    // Count my voyages by status
    const grouped = await Voyage.aggregate([
      { $match: { createdBy: Voyage.base.Types.ObjectId.createFromHexString(user.id) } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]);
    const by = Object.fromEntries(grouped.map((g) => [g._id, g.n]));

    const counts = {
      total: grouped.reduce((s, g) => s + g.n, 0),
      drafts: (by.Draft || 0) + (by.Optimized || 0),
      pending: (by.Submitted || 0) + (by.ReplanProposed || 0),
      approved: by.Approved || 0,
      inTransit: (by.Active || 0) + (by.ReplanProposed || 0),
      completed: by.Completed || 0,
      rejected: by.Rejected || 0,
    };

    const [recent, unreadAlerts] = await Promise.all([
      Voyage.find(mine)
        .sort({ updatedAt: -1 })
        .limit(5)
        .populate({ path: "vessel", select: "name type" })
        .populate({ path: "origin", select: "name code" })
        .populate({ path: "destination", select: "name code" })
        .lean(),
      Alert.countDocuments({ forUser: user.id, isRead: false }),
    ]);

    return NextResponse.json({
      counts,
      byStatus: by,
      unreadAlerts,
      recent: toVoyageRows(recent),
    });
  } catch (err) {
    console.error("Planner summary failed:", err);
    return NextResponse.json({ error: "Couldn't load the dashboard" }, { status: 500 });
  }
}