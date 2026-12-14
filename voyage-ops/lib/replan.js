import Node from "@/models/Node";
import { runIngest } from "@/lib/pipeline/ingest";
import { runRisk } from "@/lib/pipeline/risk";
import { runRoutes } from "@/lib/pipeline/routes";
import { runCost } from "@/lib/pipeline/cost";
import { buildActiveRoute } from "@/lib/activeRoute";
import { pickSelectedRoute } from "@/lib/voyageView";

const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const R_NM = 3440.065;
const rad = (d) => (d * Math.PI) / 180;
function nm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
}
function stopsNm(stops) {
  let t = 0;
  for (let i = 1; i < stops.length; i++) if (stops[i - 1].lat != null && stops[i].lat != null) t += nm(stops[i - 1], stops[i]);
  return t;
}

export const pendingReplan = (v) => [...(v.replans || [])].reverse().find((r) => r.status === "Pending") || null;

/* Default "ship is at": last point whose planned time has passed */
export function defaultShipIndex(schedule, now = Date.now()) {
  let idx = 0;
  schedule.forEach((s, i) => {
    if (i < schedule.length - 1 && new Date(s.eta).getTime() <= now) idx = i;
  });
  return idx;
}

/* Start time at "from" = now + planned sailing time from "ship is at" to "from" */
export function startTimeFor(schedule, shipIdx, fromIdx, now = new Date()) {
  const gap = new Date(schedule[fromIdx].eta).getTime() - new Date(schedule[shipIdx].eta).getTime();
  return new Date(now.getTime() + Math.max(0, gap));
}

/* Check the two picks */
export async function checkPositions(v, shipAt, from) {
  const s = v.activeRoute?.schedule || [];
  const last = s.length - 1;
  const shipIdx = s.findIndex((x, i) => i < last && x.node === shipAt);
  if (shipIdx < 0) return { error: "Pick where the ship is now" };
  const fromIdx = s.findIndex((x, i) => i >= shipIdx && i < last && x.node === from);
  if (fromIdx < 0) return { error: "Replan from must be the ship's point or a later one (not the destination)" };
  const n = await Node.findOne({ code: from }).select("name status").lean();
  if (n?.status === "closed") return { error: `${n.name} is closed. Pick another point to replan from.` };
  return { schedule: s, shipIdx, fromIdx };
}

/* Same setup as the original voyage, but starting at sea */
export function replanInput(v, fromCode, startAt) {
  const sel = pickSelectedRoute(v);
  const path = v.activeRoute.path;
  return {
    title: v.title,
    vessel: String(v.vessel?._id || v.vessel),
    origin: fromCode,
    destination: path[path.length - 1],
    departureDate: ymd(startAt),
    departureAt: startAt.toISOString(),
    deadline: v.deadline ? ymd(v.deadline) : null,
    cargo: v.cargo || {},
    priority: v.priority || "Balanced",
    fuelPriceUsdPerTon: Number(v.fuelPriceUsdPerTon ?? sel?.inputsUsed?.fuelPriceUsdPerTon ?? 600),
    replan: true,
  };
}

export const trimOption = (o) => ({
  labels: o.labels || [],
  recommended: !!o.recommended,
  fallback: !!o.fallback,
  path: o.path || [],
  distanceNm: o.distanceNm,
  durationHours: o.durationHours,
  eta: o.eta,
  berthEta: o.berthEta,
  totalCostUsd: o.totalCostUsd,
  co2Tons: o.co2Tons,
  canalsUsed: o.canalsUsed || [],
  zonesCrossed: o.zonesCrossed || [],
  flags: o.flags || {},
  meetsDeadline: o.meetsDeadline,
  pointsToWatch: o.pointsToWatch || [],
  computedAt: o.computedAt || new Date(),
});

/* Run all 4 stages in one go */
export async function findReplanRoutes(input) {
  await runIngest(input);
  await runRisk(input);
  const r = await runRoutes(input);
  const routes = (r.options || []).map((o) => ({ labels: o.labels, path: o.path, recommended: o.recommended, fallback: o.fallback }));
  if (!routes.length) return { options: [], warnings: r.warnings || [] };
  const c = await runCost({ ...input, routes });
  return { options: (c.options || []).map(trimOption), warnings: c.warnings || [] };
}

/* Re-check ONE chosen route (on submit, so we never trust the browser's numbers) */
export async function recheckRoute(input, labels, path) {
  const c = await runCost({ ...input, routes: [{ labels, path }] });
  return c.options?.[0] ? trimOption(c.options[0]) : null;
}

/* On approval: old route up to "from" + new route from "from" */
export async function mergeActiveRoute(oldRoute, fromIdx, option, startAt, { by, reason }) {
  const newPart = await buildActiveRoute({ departureDate: startAt }, option, {
    departedAt: startAt,
    by,
    reason,
    version: (oldRoute.version || 1) + 1,
  });

  const keptStops = oldRoute.schedule.slice(0, fromIdx); // up to (not incl.) "from"
  const sailedNm = stopsNm(oldRoute.schedule.slice(0, fromIdx + 1));
  const oldNm = oldRoute.distanceNm || stopsNm(oldRoute.schedule) || 1;
  const share = Math.min(1, sailedNm / oldNm);

  return {
    ...newPart,
    labels: option.labels,
    path: [...oldRoute.path.slice(0, fromIdx), ...newPart.path],
    schedule: [...keptStops, ...newPart.schedule],
    canalsUsed: option.canalsUsed || [],
    distanceNm: Math.round(sailedNm + (option.distanceNm || 0)),
    totalCostUsd: Math.round((oldRoute.totalCostUsd || 0) * share + (option.totalCostUsd || 0)),
    co2Tons: Math.round(((oldRoute.co2Tons || 0) * share + (option.co2Tons || 0)) * 10) / 10,
    departedAt: oldRoute.departedAt,
    durationHours: (new Date(newPart.arrivalEta) - new Date(oldRoute.departedAt)) / 3600000,
  };
}