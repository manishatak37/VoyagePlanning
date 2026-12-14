// THE RULES: how a voyage planner decides go / no-go.
// Pure functions (no database). Shared by step 3 (risk) and step 4 (routes).
import { pointInPolygon, lineCrossesPolygon } from "@/lib/geo";

/* ---------- Statuses ---------- */
export const STATUS_RANK = { clear: 0, caution: 1, avoid: 2, nogo: 3 };
export const STATUS_LABEL = { clear: "Clear", caution: "Caution", avoid: "Avoid if possible", nogo: "No-go" };
export const worst = (a, b) => (STATUS_RANK[b] > STATUS_RANK[a] ? b : a);

/* ---------- Thresholds (edit here) ---------- */
export const DEFAULT_MAX_WAVE_M = 6;
export const WAVE_CAUTION_RATIO = 0.8; // caution from 80% of the vessel's wave limit

// Rough wind limits by ship type (demo values, not official limits)
export const WIND_LIMITS_KN = {
  "General Cargo": 30,
  "Bulk Carrier": 34,
  Tanker: 38,
  Container: 38,
  LNG: 40,
};
export const DEFAULT_WIND_LIMIT_KN = 34;
export const WIND_CAUTION_MARGIN_KN = 6; // caution starts 6 kn below the limit

// Zone type → status
export const ZONE_RULES = {
  Conflict: "nogo",
  Restricted: "nogo",
  Storm: "nogo",
  Piracy: "avoid",
  Congestion: "caution",
};
export const PIRACY_EXTRA_COST_USD = 0;        // no extra cost for now
export const CONGESTION_HOURS_PER_SEVERITY = 2; // congestion zone severity 6 → +12 h

// Which statuses each route may pass through (used in step 4)
export const ROUTE_ALLOWED = {
  Safest: ["clear", "caution"],
  Fastest: ["clear", "caution", "avoid"],
  Cheapest: ["clear", "caution", "avoid"],
};

/* ---------- Helpers ---------- */
const ringOf = (z) => z.area?.coordinates?.[0] || [];
const when = (d) => (d ? ` on ${new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}` : "");
const newResult = () => ({ status: "clear", reasons: [], zones: [], extraCostUsd: 0, extraHours: 0 });

// reason.status: the status this reason causes ("info" = just information)
function add(result, status, text, kind) {
  result.reasons.push({ status, text, kind });
  if (status !== "info") result.status = worst(result.status, status);
}

export function vesselLimits(vessel) {
  const waveMax = vessel.maxSafeWaveM || DEFAULT_MAX_WAVE_M;
  const windMax = WIND_LIMITS_KN[vessel.type] ?? DEFAULT_WIND_LIMIT_KN;
  return {
    waveMax,
    waveCaution: Math.round(waveMax * WAVE_CAUTION_RATIO * 10) / 10,
    windMax,
    windCaution: windMax - WIND_CAUTION_MARGIN_KN,
    draftM: vessel.draftM ?? null,
  };
}

export const zonesAtPoint = (lonLat, zones) => zones.filter((z) => pointInPolygon(lonLat, ringOf(z)));
export const zonesOnLine = (line, zones) => zones.filter((z) => lineCrossesPolygon(line, ringOf(z)));

function applyZones(result, hits) {
  for (const z of hits) {
    const st = ZONE_RULES[z.type] || "caution";
    add(result, st, `Inside ${z.name} (${z.type.toLowerCase()})`, "zone");
    result.zones.push(z.name);
    if (z.type === "Piracy") result.extraCostUsd += PIRACY_EXTRA_COST_USD;
    if (z.type === "Congestion") result.extraHours += (z.severity || 0) * CONGESTION_HOURS_PER_SEVERITY;
  }
}

/* ---------- Weather rule ---------- */
// Only a real forecast can make a node No-go. Seasonal / mixed data gives Caution at most.
export function checkWeather(weather, limits, eta) {
  const result = newResult();
  if (!weather) {
    add(result, "caution", `No weather data at arrival time${when(eta)}`, "weather");
    return result;
  }

  const canBlock = weather.source === "forecast";
  const tag = canBlock ? "" : " (seasonal estimate)";
  const { waveHeightM: wave, windSpeedKn: wind } = weather;

  if (wave != null) {
    if (wave >= limits.waveMax) {
      add(result, canBlock ? "nogo" : "caution", `Waves ${wave} m ≥ ${limits.waveMax} m limit${when(eta)}${tag}`, "weather");
    } else if (wave >= limits.waveCaution) {
      const pct = Math.round((wave / limits.waveMax) * 100);
      add(result, "caution", `Waves ${wave} m, ${pct}% of ${limits.waveMax} m limit${when(eta)}${tag}`, "weather");
    }
  }

  if (wind != null) {
    if (wind >= limits.windMax) {
      add(result, canBlock ? "nogo" : "caution", `Wind ${wind} kn ≥ ${limits.windMax} kn limit${when(eta)}${tag}`, "weather");
    } else if (wind >= limits.windCaution) {
      add(result, "caution", `Strong wind ${wind} kn (limit ${limits.windMax} kn)${when(eta)}${tag}`, "weather");
    }
  }

  return result;
}

function merge(into, from) {
  for (const r of from.reasons) add(into, r.status, r.text, r.kind);
  into.zones.push(...from.zones);
  into.extraCostUsd += from.extraCostUsd;
  into.extraHours += from.extraHours;
}

/* ---------- Node checklist ---------- */
export function checkNode({ node, weather, eta, zones, limits, isEndpoint }) {
  const result = newResult();

  // ① Closed
  if (node.status === "closed") add(result, "nogo", `Closed${node.closedReason ? `: ${node.closedReason}` : ""}`, "closure");

  // ② Risk zones
  applyZones(result, zonesAtPoint(node.location.coordinates, zones));

  // ③ Weather at arrival (not for origin/destination: the ship is in port)
  if (!isEndpoint) merge(result, checkWeather(weather, limits, eta));

  // ④ Traffic (never blocks, adds time)
  if (node.type === "port" && node.port?.avgWaitHours) {
    result.extraHours += node.port.avgWaitHours;
    add(result, "info", `Port waiting ~${node.port.avgWaitHours} h`, "traffic");
  }
  if (node.type === "chokepoint") add(result, "info", "Busy chokepoint", "traffic");

  return result;
}

/* ---------- Lane checklist ---------- */
// ownStatus = the lane itself; status = worst of lane + both end nodes (for colouring)
export function checkLane({ edge, fromNode, toNode, zones, limits, fromResult, toResult }) {
  const result = newResult();
  const label = edge.name || `${edge.from} → ${edge.to}`;

  if (edge.active === false) add(result, "nogo", `${label} closed${edge.blockedReason ? `: ${edge.blockedReason}` : ""}`, "closure");

  if (edge.type !== "sea" && edge.maxDraftM && limits.draftM && limits.draftM > edge.maxDraftM) {
    add(result, "nogo", `Draft ${limits.draftM} m > ${edge.maxDraftM} m limit (${label})`, "draft");
  }

  const line = edge.geometry?.coordinates?.length
    ? edge.geometry.coordinates
    : [fromNode.location.coordinates, toNode.location.coordinates];
  applyZones(result, zonesOnLine(line, zones));

  if (edge.type !== "sea") {
    const q = edge.avgQueueHours || 0;
    result.extraHours += q;
    add(result, "info", `${label}: ~${q} h queue${edge.tollUsd ? `, toll $${edge.tollUsd.toLocaleString("en-US")}` : ""}`, "traffic");
  }

  const ownStatus = result.status;
  let status = ownStatus;
  if (fromResult) status = worst(status, fromResult.status);
  if (toResult) status = worst(status, toResult.status);

  return { ...result, ownStatus, status };
}