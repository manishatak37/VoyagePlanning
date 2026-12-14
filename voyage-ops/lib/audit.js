import { connectDB } from "@/lib/db";
import AuditLog from "@/models/AuditLog";

/**
 * Writes one audit log entry.
 * It never throws, so a logging problem can't break a save or submit.
 *
 * logAudit({ user, action, entityType, entityId, details })
 *   user       → the logged-in user ({ id, role, email }) from requireRole / getCurrentUser
 *   action     → e.g. "VOYAGE_CREATED", "VOYAGE_UPDATED", "VOYAGE_SUBMITTED"
 *   entityType → e.g. "Voyage"
 *   entityId   → the document _id
 *   details    → any small object (voyageNo, round, route name…)
 */
export async function logAudit({ user, action, entityType, entityId, details = {} }) {
  try {
    await connectDB();
    await AuditLog.create({
      user: user?.id || null,
      role: user?.role || null,
      action,
      entityType,
      entityId: entityId || null,
      details,
    });
  } catch (err) {
    console.error("Audit log failed:", err.message);
  }
}