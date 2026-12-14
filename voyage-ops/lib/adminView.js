import { toVoyageRow, pickSelectedRoute } from "@/lib/voyageView";

// One row in the Admin queue / dashboard
export function toQueueRow(v) {
  const sel = pickSelectedRoute(v);
  const last = v.submissions?.length ? v.submissions[v.submissions.length - 1] : null;
  return {
    ...toVoyageRow(v),
    planner: v.createdBy?.name || v.createdBy?.email || "—",
    flags: sel?.flags || { avoid: 0, caution: 0, clear: 0 },
    round: v.submissions?.length || 1,
    submittedAt: v.submittedAt || last?.submittedAt || null,
  };
}

export const POPULATE = [
  { path: "createdBy", select: "name email" },
  { path: "vessel", select: "name type" },
  { path: "origin", select: "name code" },
  { path: "destination", select: "name code" },
];