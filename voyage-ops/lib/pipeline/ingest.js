// STEP 2: Data ingestion
// corridor → time window → weather (cached 3h) → risk zones + closures → summary for the map
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import Node from "@/models/Node";
import Edge from "@/models/Edge";
import Vessel from "@/models/Vessel";
import RiskZone from "@/models/RiskZone";
import { findCorridor } from "./corridor";
import { fetchWeather, STEP_HOURS } from "./weather";
import { addHours, floorToHours, startOfUTCDay, toLatLng } from "@/lib/geo";
import { applyScenario } from "./scenario";

export const CACHE_HOURS = 3;
export const DETOUR_RATIO = 2.0; // Cape route is ~1.78× Suez, so 2.0 keeps it in
export const MAX_WINDOW_DAYS = 60;
const DAY_MS = 24 * 3600 * 1000;

export class PipelineError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "PipelineError";
    this.status = status;
  }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function coversWindow(forecast, start, end) {
  if (!forecast?.length) return false;
  const first = new Date(forecast[0].time);
  const last = new Date(forecast[forecast.length - 1].time);
  return first <= start && last >= addHours(end, -STEP_HOURS);
}

// Weather entry closest to a time (within one step), or null
function weatherAt(forecast = [], time) {
  if (!forecast.length || !time) return null;
  const t = new Date(time).getTime();
  let best = null;
  let bestDiff = Infinity;
  for (const f of forecast) {
    const diff = Math.abs(new Date(f.time).getTime() - t);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f;
    }
  }
  if (!best || bestDiff > STEP_HOURS * 3600 * 1000) return null;
  return {
    time: best.time,
    waveHeightM: best.waveHeightM ?? null,
    windSpeedKn: best.windSpeedKn ?? null,
    source: best.source || "forecast",
  };
}

export async function runIngest(input = {}) {
  const now = new Date();

  /* ---- 1. Validate input (never trust the browser) ---- */
  const { vessel: vesselId, origin, destination, departureDate } = input;
  if (!mongoose.isValidObjectId(vesselId)) throw new PipelineError("Select a valid vessel");
  if (!origin || !destination) throw new PipelineError("Select both origin and destination ports");
  if (origin === destination) throw new PipelineError("Origin and destination must be different");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate || "")) throw new PipelineError("Departure date must be in YYYY-MM-DD format");

  const departure = new Date(`${departureDate}T00:00:00Z`);
  if (isNaN(departure.getTime())) throw new PipelineError("Invalid departure date");
  if (departure < new Date(startOfUTCDay(now).getTime() - DAY_MS)) throw new PipelineError("Departure can't be in the past");

  /* ---- 2. Load data ---- */
  await connectDB();
  const [vessel, nodes, edges] = await Promise.all([
    Vessel.findOne({ _id: vesselId, isActive: true }).select("name type speedKnots fuelPerDayTons draftM maxSafeWaveM status").lean(),
    Node.find({}).select("code name type group region status closedReason location port risk forecast").lean(),
    Edge.find({}).select("from to type name distanceNm active blockedReason bidirectional geometry").lean(),
  ]);

  applyScenario({ nodes, edges }, input.scenario); // what-if (simulator), in memory only

  if (!vessel) throw new PipelineError("Vessel not found", 404);
  if (vessel.status !== "Available" && !input.replan && !input.simulate)
    throw new PipelineError(`${vessel.name} is ${vessel.status}. Pick an available vessel.`, 409);


  if (!(vessel.speedKnots > 0)) throw new PipelineError(`${vessel.name} has no valid speed set`, 422);

  const byCode = new Map(nodes.map((n) => [n.code, n]));
  for (const [label, code] of [["Origin", origin], ["Destination", destination]]) {
    const n = byCode.get(code);
    if (!n) throw new PipelineError(`${label} port ${code} not found`, 404);
    if (n.status === "closed") throw new PipelineError(`${label} port ${n.name} is closed`, 409);
  }

  /* ---- 3. Corridor ---- */
  const corridor = findCorridor({
    nodes,
    edges,
    origin,
    destination,
    speedKnots: vessel.speedKnots,
    departure,
    detourRatio: DETOUR_RATIO,
  });
  if (!corridor.ok) {
    throw new PipelineError(
      `No sea route found between ${byCode.get(origin).name} and ${byCode.get(destination).name}. Check the sea lanes in Master Data.`,
      422
    );
  }

  /* ---- 4. Time window: departure → latest arrival + 1 day ---- */
  const warnings = [];
  const windowStart = floorToHours(departure, STEP_HOURS);
  let windowEnd = addHours(departure, Math.max(...corridor.nodes.map((c) => c.etaHours)) + 24);
  const maxEnd = new Date(departure.getTime() + MAX_WINDOW_DAYS * DAY_MS);
  if (windowEnd > maxEnd) {
    windowEnd = maxEnd;
    warnings.push(`Weather window capped at ${MAX_WINDOW_DAYS} days.`);
  }

  const corridorInfo = new Map(corridor.nodes.map((c) => [c.code, c]));
  const corridorNodes = corridor.nodes.map((c) => byCode.get(c.code));

  /* ---- 5. Weather: use cache if < 3h old AND covers the window ---- */
  const isCached = (n) =>
    n.risk?.fetchedAt &&
    now - new Date(n.risk.fetchedAt) < CACHE_HOURS * 3600 * 1000 &&
    coversWindow(n.forecast, windowStart, windowEnd);

  const dataStatus = new Map();
  const forecasts = new Map();
  const toFetch = [];

  for (const n of corridorNodes) {
    if (isCached(n)) {
      dataStatus.set(n.code, "cached");
      forecasts.set(n.code, n.forecast);
    } else {
      toFetch.push(n);
    }
  }

  let apiErrors = [];
  let seasonalWaveMissing = false;

  if (toFetch.length) {
    const result = await fetchWeather(
      toFetch.map((n) => ({ lat: n.location.coordinates[1], lng: n.location.coordinates[0] })),
      windowStart,
      windowEnd
    );
    apiErrors = result.errors;
    seasonalWaveMissing = result.seasonalWaveMissing;

    const ops = [];
    toFetch.forEach((n, i) => {
      const tl = result.timelines[i] || [];
      if (tl.length) {
        forecasts.set(n.code, tl);
        dataStatus.set(n.code, "fresh");
        ops.push({ updateOne: { filter: { _id: n._id }, update: { $set: { forecast: tl, "risk.fetchedAt": now } } } });
      } else if (n.forecast?.length) {
        forecasts.set(n.code, n.forecast); // keep older data
        dataStatus.set(n.code, "stale");
      } else {
        forecasts.set(n.code, []);
        dataStatus.set(n.code, "failed");
      }
    });
    if (ops.length) await Node.bulkWrite(ops);
  }

  const failed = corridorNodes.filter((n) => dataStatus.get(n.code) === "failed");
  const stale = corridorNodes.filter((n) => dataStatus.get(n.code) === "stale");

  if (failed.length === corridorNodes.length) {
    throw new PipelineError(
      `Couldn't get weather data${apiErrors[0] ? ` (${apiErrors[0]})` : ""}. Check the server's internet connection and try again.`,
      502
    );
  }
  if (failed.length)
    warnings.push(`${plural(failed.length, "node")} without weather data: ${failed.slice(0, 5).map((n) => n.code).join(", ")}${failed.length > 5 ? "…" : ""}`);
  if (stale.length) warnings.push(`${plural(stale.length, "node")} use older weather data because the weather service didn't respond.`);
  if (apiErrors.length) warnings.push(`Weather service: ${apiErrors[0]}`);
  if (seasonalWaveMissing) warnings.push("Seasonal wave data wasn't available, so later parts of the voyage use wind only.");

  /* ---- 6. Forecast coverage ---- */
  let forecastUntil = null;
  for (const n of corridorNodes) {
    let last = null;
    for (const f of forecasts.get(n.code) || []) if ((f.source || "forecast") === "forecast") last = f.time;
    if (last) {
      const t = new Date(last);
      if (!forecastUntil || t < forecastUntil) forecastUntil = t;
    }
  }
  const voyageEndEstimate = addHours(departure, corridor.shortestNm / vessel.speedKnots);
  const beyond = corridor.nodes.filter((c) => !forecastUntil || c.eta > forecastUntil);
  if (beyond.length) {
    warnings.push(
      `${beyond.length} of ${corridor.nodes.length} nodes are reached after the forecast range. Seasonal estimates (same dates last year) are used there.`
    );
  }

  /* ---- 7. Risk zones active during the window + which corridor nodes they cover ---- */
  const zonesRaw = await RiskZone.find({
    active: true,
    $and: [
      { $or: [{ validFrom: null }, { validFrom: { $lte: windowEnd } }] },
      { $or: [{ validTo: null }, { validTo: { $gte: windowStart } }] },
    ],
  })
    .select("name type severity area validFrom validTo")
    .lean();

  const corridorCodes = corridor.nodes.map((c) => c.code);
  const riskZones = await Promise.all(
    zonesRaw.map(async (z) => {
      let affectedNodes = [];
      try {
        affectedNodes = await Node.find({
          code: { $in: corridorCodes },
          location: { $geoWithin: { $geometry: z.area } },
        }).distinct("code");
      } catch {
        warnings.push(`Risk zone "${z.name}" has an invalid shape and was skipped.`);
      }
      return {
        _id: z._id,
        name: z.name,
        type: z.type,
        severity: z.severity,
        validTo: z.validTo || null,
        polygon: (z.area?.coordinates?.[0] || []).map(toLatLng),
        affectedNodes,
      };
    })
  );

  /* ---- 8. Closures ---- */
  const closures = {
    nodes: nodes.filter((n) => n.status === "closed").map((n) => ({ code: n.code, name: n.name, reason: n.closedReason || "" })),
    edges: edges
      .filter((e) => e.active === false)
      .map((e) => ({ from: e.from, to: e.to, name: e.name || "", reason: e.blockedReason || "" })),
  };

  /* ---- 9. Response for the map + side panel ---- */
  const shortestSet = new Set(corridor.shortestPath);

  const outNodes = nodes.map((n) => {
    const c = corridorInfo.get(n.code);
    const base = {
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
      inCorridor: !!c,
    };
    if (!c) return base;
    return {
      ...base,
      distFromOriginNm: c.distFromOriginNm,
      distToDestNm: c.distToDestNm,
      eta: c.eta,
      onShortestPath: shortestSet.has(n.code),
      dataStatus: dataStatus.get(n.code),
      weatherAtEta: weatherAt(forecasts.get(n.code), c.eta),
    };
  });

  const outEdges = edges.map((e) => ({
    from: e.from,
    to: e.to,
    type: e.type || "sea",
    name: e.name || "",
    distanceNm: e.distanceNm,
    active: e.active !== false,
    inCorridor: corridorInfo.has(e.from) && corridorInfo.has(e.to),
    geometry: e.geometry?.coordinates?.length ? e.geometry.coordinates.map(toLatLng) : null,
  }));

  const count = (s) => corridorNodes.filter((n) => dataStatus.get(n.code) === s).length;

  return {
    generatedAt: now,
    setup: {
      origin,
      destination,
      departure,
      vessel: { _id: vessel._id, name: vessel.name, type: vessel.type, speedKnots: vessel.speedKnots },
    },
    window: { start: windowStart, end: windowEnd },
    corridor: {
      shortestNm: corridor.shortestNm,
      limitNm: corridor.limitNm,
      detourRatio: corridor.detourRatio,
      shortestPath: corridor.shortestPath,
      nodeCount: corridor.nodes.length,
    },
    nodes: outNodes,
    edges: outEdges,
    riskZones,
    closures,
    coverage: { forecastUntil, voyageEndEstimate, beyondForecast: beyond.length },
    stats: { total: corridorNodes.length, fresh: count("fresh"), cached: count("cached"), stale: count("stale"), failed: count("failed") },
    warnings,
  };
}