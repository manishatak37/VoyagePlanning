// Shared start for every pipeline stage:
// validate setup → load vessel, nodes, edges, zones → corridor + arrival times → time window
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import Node from "@/models/Node";
import Edge from "@/models/Edge";
import Vessel from "@/models/Vessel";
import RiskZone from "@/models/RiskZone";
import { findCorridor } from "./corridor";
import { STEP_HOURS } from "./weather";
import { addHours, floorToHours, startOfUTCDay, toLatLng } from "@/lib/geo";
import { resolveExpiredDisruptions } from "@/lib/disruptions";
import { applyScenario } from "./scenario";

export const DETOUR_RATIO = 2.0; // Cape is ~1.78× Suez, so 2.0 keeps it in
export const MAX_WINDOW_DAYS = 60;
const DAY_MS = 24 * 3600 * 1000;

export class PipelineError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "PipelineError";
    this.status = status;
  }
}

export async function loadStageContext(input = {}) {
  const now = new Date();

  /* Validate (never trust the browser) */
  const { vessel: vesselId, origin, destination, departureDate, departureAt } = input;
  if (!mongoose.isValidObjectId(vesselId)) throw new PipelineError("Select a valid vessel");
  if (!origin || !destination) throw new PipelineError("Select both origin and destination ports");
  if (origin === destination) throw new PipelineError("Origin and destination must be different");

  let departure;
  if (departureAt) {
    // Replan: exact start time at sea
    departure = new Date(departureAt);
    if (isNaN(departure.getTime())) throw new PipelineError("Invalid start time");
    if (departure.getTime() < now.getTime() - 6 * 3600 * 1000) throw new PipelineError("Start time can't be in the past");
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate || "")) throw new PipelineError("Departure date must be in YYYY-MM-DD format");
    departure = new Date(`${departureDate}T00:00:00Z`);
    if (isNaN(departure.getTime())) throw new PipelineError("Invalid departure date");
    if (departure < new Date(startOfUTCDay(now).getTime() - DAY_MS)) throw new PipelineError("Departure can't be in the past");
  }

  /* Load */
  await connectDB();
  await resolveExpiredDisruptions();
  const [vessel, nodes, edges, zonesRaw] = await Promise.all([
    Vessel.findOne({ _id: vesselId, isActive: true }).select("name type speedKnots fuelPerDayTons dailyCostUsd draftM maxSafeWaveM status").lean(),
    Node.find({}).select("code name type group region status closedReason location port risk forecast").lean(),
    Edge.find({}).select("from to type name distanceNm active blockedReason bidirectional geometry transitHours avgQueueHours tollUsd maxDraftM").lean(),
    RiskZone.find({ active: true }).select("name type severity area validFrom validTo").lean(),
  ]);

  applyScenario({ nodes, edges, zones: zonesRaw }, input.scenario); // what-if (simulator), in memory only

  if (!vessel) throw new PipelineError("Vessel not found", 404);
  if (vessel.status !== "Available" && !input.replan && !input.simulate) throw new PipelineError(`${vessel.name} is ${vessel.status}. Pick an available vessel.`, 409);
  if (!(vessel.speedKnots > 0)) throw new PipelineError(`${vessel.name} has no valid speed set`, 422);

  const byCode = new Map(nodes.map((n) => [n.code, n]));
  for (const [label, code] of [["Origin", origin], ["Destination", destination]]) {
    const n = byCode.get(code);
    if (!n) throw new PipelineError(`${label} port ${code} not found`, 404);
    if (n.status === "closed") throw new PipelineError(`${label} port ${n.name} is closed`, 409);
  }

  /* Corridor + arrival times */
  const corridor = findCorridor({ nodes, edges, origin, destination, speedKnots: vessel.speedKnots, departure, detourRatio: DETOUR_RATIO });
  if (!corridor.ok) {
    throw new PipelineError(
      `No sea route found between ${byCode.get(origin).name} and ${byCode.get(destination).name}. Check the sea lanes in Master Data.`,
      422
    );
  }

  /* Time window: departure → latest arrival + 1 day */
  const warnings = [];
  const windowStart = floorToHours(departure, STEP_HOURS);
  let windowEnd = addHours(departure, Math.max(...corridor.nodes.map((c) => c.etaHours)) + 24);
  const maxEnd = new Date(departure.getTime() + MAX_WINDOW_DAYS * DAY_MS);
  if (windowEnd > maxEnd) {
    windowEnd = maxEnd;
    warnings.push(`Weather window capped at ${MAX_WINDOW_DAYS} days.`);
  }

  /* Zones active during the voyage window */
  const zones = zonesRaw.filter(
    (z) =>
      z.area?.coordinates?.[0]?.length >= 4 &&
      (!z.validFrom || new Date(z.validFrom) <= windowEnd) &&
      (!z.validTo || new Date(z.validTo) >= windowStart)
  );

  const corridorInfo = new Map(corridor.nodes.map((c) => [c.code, c]));
  const corridorNodes = corridor.nodes.map((c) => byCode.get(c.code));

  return {
    now, input, origin, destination, departure, vessel,
    nodes, edges, byCode, zones,
    corridor, corridorInfo, corridorNodes,
    windowStart, windowEnd, warnings,
  };
}

/* ---------- Shapes the map needs (shared by all stages) ---------- */
export function toMapNode(n, { origin, destination, corridorInfo }) {
  return {
    code: n.code,
    name: n.name,
    type: n.type,
    group: n.group || null,
    region: n.region || "",
    status: n.status,
    closedReason: n.closedReason || "",
    lat: n.location.coordinates[1],
    lng: n.location.coordinates[0],
    isEndpoint: n.code === origin || n.code === destination,
    inCorridor: corridorInfo.has(n.code),
  };
}

export function toMapEdge(e, { corridorInfo }) {
  return {
    from: e.from,
    to: e.to,
    type: e.type || "sea",
    name: e.name || "",
    distanceNm: e.distanceNm,
    active: e.active !== false,
    inCorridor: corridorInfo.has(e.from) && corridorInfo.has(e.to),
    geometry: e.geometry?.coordinates?.length ? e.geometry.coordinates.map(toLatLng) : null,
  };
}

export function toMapZone(z, affectedNodes = []) {
  return {
    _id: z._id,
    name: z.name,
    type: z.type,
    severity: z.severity,
    validTo: z.validTo || null,
    polygon: (z.area?.coordinates?.[0] || []).map(toLatLng),
    affectedNodes,
  };
}