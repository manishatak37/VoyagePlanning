import Disruption from "@/models/Disruption";
import RiskZone from "@/models/RiskZone";
import Node from "@/models/Node";
import Edge from "@/models/Edge";
import Voyage from "@/models/Voyage";
import Alert from "@/models/Alert";
import { pickSelectedRoute } from "@/lib/voyageView";
import { loadNodeMap } from "@/lib/activeRoute";
import { emailUsers } from "@/lib/email";

export const DISRUPTION_TYPES = ["Storm", "Conflict", "Piracy", "Closure", "Advisory"];
export const ZONE_TYPES = ["Storm", "Conflict", "Piracy"]; // create a RiskZone
export const AREA_TYPES = [...ZONE_TYPES, "Advisory"]; // need a box on the map
const WATCHED = ["Active", "ReplanProposed", "Approved", "Submitted"];

/* ---------- Geometry ([lng, lat]) ---------- */
export const boxToPolygon = ({ south, west, north, east }) => ({
  type: "Polygon",
  coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
});

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segmentsCross(p1, p2, p3, p4) {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function legHitsRing(a, b, ring) {
  if (pointInRing(a.lng, a.lat, ring) || pointInRing(b.lng, b.lat, ring)) return true;
  const p1 = [a.lng, a.lat];
  const p2 = [b.lng, b.lat];
  for (let i = 0; i < ring.length - 1; i++) if (segmentsCross(p1, p2, ring[i], ring[i + 1])) return true;
  return false;
}

/* ---------- Validate the Admin's form ---------- */
export async function validateDisruption(body = {}) {
  const errors = {};
  const type = body.type;
  if (!DISRUPTION_TYPES.includes(type)) errors.type = "Choose a type";

  const title = String(body.title || "").trim().slice(0, 120);
  if (title.length < 3) errors.title = "Write a title (at least 3 characters)";

  const message = String(body.message || "").trim().slice(0, 1000);

  const severity = Math.round(Number(body.severity));
  if (!(severity >= 1 && severity <= 10)) errors.severity = "Severity must be 1 to 10";

  let validTo = null;
  if (body.validTo) {
    validTo = new Date(body.validTo);
    if (isNaN(validTo.getTime()) || validTo <= new Date()) errors.validTo = "End date must be in the future";
  }

  let area = null;
  if (AREA_TYPES.includes(type)) {
    const b = body.area || {};
    const [s, w, n, e] = [b.south, b.west, b.north, b.east].map(Number);
    if (![s, w, n, e].every(Number.isFinite) || s < -85 || n > 85 || w < -180 || e > 180 || n <= s || e <= w) {
      errors.area = "Draw a box on the map (click two corners)";
    } else if (n - s > 40 || e - w > 60) {
      errors.area = "The box is too large (max 40° tall × 60° wide)";
    } else {
      area = boxToPolygon({ south: s, west: w, north: n, east: e });
    }
  }

  const targets = [];
  if (type === "Closure") {
    const raw = Array.isArray(body.targets) ? body.targets.slice(0, 20) : [];
    for (const t of raw) {
      if (t?.kind === "node" && t.code) {
        const code = String(t.code).toUpperCase();
        const n = await Node.findOne({ code }).select("code name").lean();
        if (n) targets.push({ kind: "node", code: n.code, name: n.name });
      } else if (t?.kind === "edge" && t.from && t.to) {
        const from = String(t.from).toUpperCase();
        const to = String(t.to).toUpperCase();
        const e = await Edge.findOne({ $or: [{ from, to }, { from: to, to: from }] }).select("from to name").lean();
        if (e) targets.push({ kind: "edge", from: e.from, to: e.to, name: e.name || `${e.from} – ${e.to}` });
      }
    }
    if (!targets.length) errors.targets = "Pick at least one canal, strait or point to close";
  }

  return { errors, data: { type, title, message, severity, validFrom: new Date(), validTo, area, targets } };
}

/* ---------- Which voyages does it hit? ---------- */
export async function findAffected(d) {
  const voyages = await Voyage.find({ status: { $in: WATCHED } })
    .select("voyageNo status createdBy activeRoute.path routeOptions._id routeOptions.path routeOptions.recommended selectedRouteId")
    .lean();

  const routes = voyages
    .map((v) => ({ v, path: (v.activeRoute?.path?.length ? v.activeRoute.path : pickSelectedRoute(v)?.path || []).map((p) => String(p).toUpperCase()) }))
    .filter((r) => r.path.length);

  const ring = d.area?.coordinates?.[0];
  const coords = ring?.length >= 4 ? await loadNodeMap(routes.flatMap((r) => r.path)) : {};
  const nodeTargets = (d.targets || []).filter((t) => t.kind === "node");
  const edgeTargets = (d.targets || []).filter((t) => t.kind === "edge");

  const out = [];
  for (const { v, path } of routes) {
    let reason = null;
    for (let i = 0; i < path.length && !reason; i++) {
      const code = path[i];
      const nt = nodeTargets.find((t) => t.code === code);
      if (nt) reason = `Route passes ${nt.name} (closed)`;

      if (!reason && i > 0) {
        const prev = path[i - 1];
        const et = edgeTargets.find((t) => (t.from === prev && t.to === code) || (t.from === code && t.to === prev));
        if (et) reason = `Route uses ${et.name} (closed)`;
      }

      if (!reason && ring) {
        const b = coords[code];
        const a = i > 0 ? coords[path[i - 1]] : null;
        const hit = a && b ? legHitsRing(a, b, ring) : b ? pointInRing(b.lng, b.lat, ring) : false;
        if (hit) reason = `Route crosses the ${d.type.toLowerCase()} area near ${b?.name || code}`;
      }
    }
    if (reason) out.push({ voyage: v._id, voyageNo: v.voyageNo, status: v.status, planner: v.createdBy, reason });
  }
  return out;
}

/* ---------- Change the data the pipeline reads ---------- */
export async function applyDisruption(d, user) {
  if (ZONE_TYPES.includes(d.type)) {
    const zone = await RiskZone.create({
      name: d.title,
      type: d.type,
      severity: d.severity,
      area: d.area,
      active: true,
      validFrom: d.validFrom,
      validTo: d.validTo || undefined,
      source: "Manual",
      createdBy: user.id,
    });
    return { linkedZone: zone._id, targets: d.targets };
  }

  if (d.type === "Closure") {
    const reason = `Disruption: ${d.title}`;
    const targets = [];
    for (const t of d.targets) {
      if (t.kind === "node") {
        const n = await Node.findOne({ code: t.code }).select("status").lean();
        const wasClosed = n?.status === "closed";
        targets.push({ ...t, wasClosed });
        if (!wasClosed) await Node.updateOne({ code: t.code }, { $set: { status: "closed", closedReason: reason } });
      } else {
        const filter = { $or: [{ from: t.from, to: t.to }, { from: t.to, to: t.from }] };
        const e = await Edge.findOne(filter).select("active").lean();
        const wasClosed = e?.active === false;
        targets.push({ ...t, wasClosed });
        if (!wasClosed) await Edge.updateMany(filter, { $set: { active: false, blockedReason: reason } });
      }
    }
    return { linkedZone: null, targets };
  }

  return { linkedZone: null, targets: d.targets || [] }; // Advisory: no data change
}

/* ---------- Undo the data change (on resolve / expiry) ---------- */
export async function undoDisruption(d) {
  if (d.linkedZone) await RiskZone.updateOne({ _id: d.linkedZone }, { $set: { active: false } });

  if (d.type === "Closure") {
    for (const t of d.targets || []) {
      if (t.wasClosed) continue; // it was closed before us → leave it
      const match =
        t.kind === "node"
          ? { kind: "node", code: t.code }
          : { kind: "edge", $or: [{ from: t.from, to: t.to }, { from: t.to, to: t.from }] };
      const stillClosedByOther = await Disruption.exists({ _id: { $ne: d._id }, status: "Active", targets: { $elemMatch: match } });
      if (stillClosedByOther) continue;

      if (t.kind === "node") {
        await Node.updateOne({ code: t.code }, { $set: { status: "open" }, $unset: { closedReason: "" } });
      } else {
        await Edge.updateMany(
          { $or: [{ from: t.from, to: t.to }, { from: t.to, to: t.from }] },
          { $set: { active: true }, $unset: { blockedReason: "" } }
        );
      }
    }
  }
}

/* ---------- Alerts to Planners ---------- */
const NEXT_STEP = {
  Active: "Replan required.",
  ReplanProposed: "Your pending replan may need updating.",
  Approved: "Review the route before starting.",
  Submitted: "The Admin will take this into account.",
};
const alertSeverity = (s) => (s >= 7 ? "High" : s >= 4 ? "Medium" : "Low");

export async function notifyAffected(d, affected = [], mode = "created") {
  const list = affected.filter((a) => a.planner);
  if (!list.length) return;
  try {
    await Alert.insertMany(
      list.map((a) => ({
        voyage: a.voyage,
        type: "Disruption",
        severity: mode === "resolved" ? "Low" : alertSeverity(d.severity),
        message:
          mode === "resolved"
            ? `${a.voyageNo}: "${d.title}" has been resolved.`
            : `${a.voyageNo}: ${d.title} (${d.type}) affects your route. ${NEXT_STEP[a.status] || ""}`.trim(),
        forUser: a.planner,
      }))
    );
        if (mode === "created") {
      for (const a of list) {
        after(() =>
          emailUsers([a.planner], {
            subject: `[Voyage Ops] ${a.voyageNo}: ${d.title}`,
            lines: [
              `${d.title} (${d.type}, severity ${d.severity}) affects ${a.voyageNo}.`,
              a.reason,
              d.message || null,
              NEXT_STEP[a.status] || null,
            ].filter(Boolean),
            path: `/planner/voyages/${a.voyage}`,
            linkText: a.status === "Active" ? "Open voyage and replan" : "Open voyage",
          })
        );
      }
    }
  } catch (e) {
    console.error("Disruption alerts failed:", e.message);
  }
}

/* ---------- End date passed → resolve automatically ---------- */
export async function resolveExpiredDisruptions() {
  try {
    const now = new Date();
    const expired = await Disruption.find({ status: "Active", validTo: { $ne: null, $lte: now } }).lean();
    for (const d of expired) {
      const r = await Disruption.updateOne({ _id: d._id, status: "Active" }, { $set: { status: "Resolved", resolvedAt: now, resolveNote: "Expired (end date passed)" } });
      if (r.modifiedCount) {
        await undoDisruption(d);
        await notifyAffected(d, d.affected, "resolved");
      }
    }
  } catch (e) {
    console.error("Expiry check failed:", e.message);
  }
}

/* ---------- For voyage pages ---------- */
export function activeDisruptionsFor(voyageId) {
  return Disruption.find({ status: "Active", "affected.voyage": voyageId })
    .select("title type severity message validFrom validTo")
    .sort({ severity: -1 })
    .lean();
}