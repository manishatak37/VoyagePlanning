// Turns Voyage documents into simple rows for lists (My Voyages, Dashboard, Monitoring).

const STATUS_LABELS = {
  Draft: "Draft",
  Optimized: "Draft",
  Submitted: "Pending approval",
  Approved: "Approved",
  Rejected: "Rejected",
  Active: "In transit",
  ReplanProposed: "Replan pending",
  Completed: "Completed",
  Cancelled: "Cancelled",
};

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || "—";
}

/* The chosen route: selectedRouteId → recommended → first */
export function pickSelectedRoute(v) {
  const opts = v?.routeOptions || [];
  if (!opts.length) return null;
  return (
    opts.find((o) => v.selectedRouteId && String(o._id) === String(v.selectedRouteId)) ||
    opts.find((o) => o.recommended) ||
    opts[0]
  );
}

/* Port can be a populated Node, a plain id, or a string */
function portName(p, fallback) {
  if (!p) return fallback || "—";
  if (typeof p === "string") return fallback || p;
  return p.name || p.code || fallback || "—";
}

const EDITABLE = ["Draft", "Rejected"];

export function toVoyageRow(v) {
  const route = pickSelectedRoute(v);
  const originName = portName(v.origin, v.originName);
  const destinationName = portName(v.destination, v.destinationName);
  const vessel = v.vessel && typeof v.vessel === "object" ? v.vessel : null;

  return {
    _id: String(v._id),
    id: String(v._id),
    voyageNo: v.voyageNo || "—",
    title: v.title || `${originName} → ${destinationName}`,
    status: v.status,
    statusLabel: statusLabel(v.status),
    editable: EDITABLE.includes(v.status),

    vessel: vessel ? { _id: String(vessel._id), name: vessel.name, type: vessel.type } : null,
    vesselName: vessel?.name || "—",

    origin: originName,
    destination: destinationName,
    originName,
    destinationName,
    routeText: `${originName} → ${destinationName}`,

    departureDate: v.departureDate || null,
    deadline: v.deadline || null,
    cargo: v.cargo || null,
    priority: v.priority || null,

    // From the chosen route (null if routes not calculated yet)
    routeLabels: route?.labels || [],
    routeLabel: route?.labels?.join(" · ") || null,
    eta: route?.eta || null,
    berthEta: route?.berthEta || null,
    durationHours: route?.durationHours ?? null,
    distanceNm: route?.distanceNm ?? null,
    totalCostUsd: route?.totalCostUsd ?? null,
    co2Tons: route?.co2Tons ?? null,
    meetsDeadline: route?.meetsDeadline ?? null,
    canalsUsed: route?.canalsUsed || [],

    submittedAt: v.submittedAt || null,
    adminComment: v.adminComment || null,
    createdAt: v.createdAt || null,
    updatedAt: v.updatedAt || null,
  };
}

export function toVoyageRows(list = []) {
  return list.map(toVoyageRow);
}