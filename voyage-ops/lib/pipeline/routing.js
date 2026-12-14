// Time-aware route search + path evaluation.
// Reused by step 4 (routes), step 5 (cost), and later What-If / re-plans.
import { MinHeap } from "./graph";
import { checkNode, checkLane, zonesAtPoint, ROUTE_ALLOWED } from "./rules";
import { weatherAt } from "./weather";
import { breakdown, CO2_PER_TON_FUEL, DEFAULT_DAILY_COST_USD } from "./costing";

const HOUR_MS = 3600 * 1000;
const PENALTY_AVOID = 1000; // only for the "least-risk" fallback
const PENALTY_CAUTION = 50;

export const laneKey = (e) => `${e.from}|${e.to}`;

// Hours on a lane: sailing (moving) + waiting (canal queue)
export function laneTime(edge, speedKnots) {
  const wait = edge.avgQueueHours || 0;
  const sail = edge.type === "canal" && edge.transitHours ? edge.transitHours : edge.distanceNm / speedKnots;
  return { sail, wait };
}

export const fuelPriceOf = (ctx) => (Number(ctx.input.fuelPriceUsdPerTon) > 0 ? Number(ctx.input.fuelPriceUsdPerTon) : 600);
export const dailyCostOf = (vessel) => (vessel.dailyCostUsd > 0 ? vessel.dailyCostUsd : DEFAULT_DAILY_COST_USD);

/* ---------- Search (step 4) ---------- */
export function searchRoute({ ctx, adj, mode, limits, nodeZones, laneStatic, penalize = false }) {
  const { vessel, departure, origin, destination, byCode } = ctx;
  const allowed = new Set(penalize ? ["clear", "caution", "avoid"] : ROUTE_ALLOWED[mode]);
  const fuelPrice = fuelPriceOf(ctx);
  const dailyCost = dailyCostOf(vessel);

  const best = new Map([[origin, { cost: 0, time: departure.getTime(), prev: null, result: null, weather: null }]]);
  const done = new Set();
  const heap = new MinHeap();
  heap.push([0, origin]);

  while (heap.size) {
    const [cost, u] = heap.pop();
    if (done.has(u)) continue;
    done.add(u);
    if (u === destination) break;

    const cur = best.get(u);
    for (const { to, edge } of adj.get(u) || []) {
      if (done.has(to)) continue;

      const lane = laneStatic.get(laneKey(edge));
      if (!lane || !allowed.has(lane.ownStatus)) continue;

      const { sail, wait } = laneTime(edge, vessel.speedKnots);
      const hours = sail + wait;
      const arrive = cur.time + hours * HOUR_MS;

      const node = byCode.get(to);
      const eta = new Date(arrive);
      const weather = weatherAt(node.forecast, eta);
      const result = checkNode({
        node,
        weather,
        eta,
        zones: nodeZones.get(to) || [],
        limits,
        isEndpoint: to === origin || to === destination,
      });
      if (!allowed.has(result.status)) continue;

      // Cheapest: fuel while sailing + vessel cost for every hour (sailing + waiting) + tolls
      let step =
        mode === "Cheapest"
          ? (sail / 24) * vessel.fuelPerDayTons * fuelPrice + (hours / 24) * dailyCost + (edge.tollUsd || 0)
          : hours;

      if (penalize) {
        if (result.status === "avoid") step += PENALTY_AVOID;
        if (result.status === "caution") step += PENALTY_CAUTION;
        if (lane.ownStatus === "avoid") step += PENALTY_AVOID;
      }

      const next = cost + step;
      if (next < (best.get(to)?.cost ?? Infinity)) {
        best.set(to, { cost: next, time: arrive, prev: { from: u, edge }, result, weather, lane });
        heap.push([next, to]);
      }
    }
  }

  if (!best.has(destination)) return null;

  const steps = [];
  let code = destination;
  while (code !== origin) {
    const b = best.get(code);
    steps.unshift({ code, ...b });
    code = b.prev.from;
  }
  return { mode, origin, steps };
}

/* ---------- Evaluate a GIVEN path (step 5) ---------- */
// Lookup for "A|B" → edge, in both directions when the lane is two-way
export function buildEdgeLookup(edges) {
  const m = new Map();
  for (const e of edges) {
    m.set(`${e.from}|${e.to}`, e);
    if (e.bidirectional !== false) m.set(`${e.to}|${e.from}`, e);
  }
  return m;
}

export function evaluatePath({ path, ctx, limits, edgeLookup }) {
  const { vessel, departure, byCode, origin, destination, zones } = ctx;

  if (!Array.isArray(path) || path.length < 2) return { ok: false, error: "The route has no path" };
  if (path[0] !== origin || path[path.length - 1] !== destination) {
    return { ok: false, error: "The route doesn't start at the origin and end at the destination" };
  }

  let time = departure.getTime();
  const steps = [];

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const edge = edgeLookup.get(`${a}|${b}`);
    const node = byCode.get(b);
    if (!edge || !node) return { ok: false, error: `There is no sea lane between ${a} and ${b}` };

    const lane = checkLane({ edge, fromNode: byCode.get(edge.from), toNode: byCode.get(edge.to), zones, limits });
    const { sail, wait } = laneTime(edge, vessel.speedKnots);
    time += (sail + wait) * HOUR_MS;

    const eta = new Date(time);
    const weather = weatherAt(node.forecast, eta);
    const result = checkNode({
      node,
      weather,
      eta,
      zones: zonesAtPoint(node.location.coordinates, zones),
      limits,
      isEndpoint: b === origin || b === destination,
    });

    steps.push({ code: b, time, prev: { from: a, edge }, result, weather, lane });
  }

  return { ok: true, found: { origin, steps } };
}

/* ---------- Summary: numbers, points to watch, inputsUsed ---------- */
export function summarizeRoute(found, ctx, laneStatic) {
  const { vessel, departure, byCode, input, origin, destination } = ctx;

  let distanceNm = 0;
  let sailingHours = 0;
  let waitHours = 0;
  const tollsUsd = {};
  const canalsUsed = [];
  const zonesCrossed = new Set();
  const flags = { clear: 0, caution: 0, avoid: 0, nogo: 0 };
  const pointsToWatch = [];
  const path = [found.origin];
  const nodeStatus = {};
  const canalEvents = [];

  for (const s of found.steps) {
    const e = s.prev.edge;
    const { sail, wait } = laneTime(e, vessel.speedKnots);
    distanceNm += e.distanceNm;
    sailingHours += sail;
    waitHours += wait;
    if (e.tollUsd) {
      const name = e.name || laneKey(e);
      tollsUsd[name] = (tollsUsd[name] || 0) + e.tollUsd;
    }
    if (e.type === "canal") {
      if (e.name && !canalsUsed.includes(e.name)) canalsUsed.push(e.name);
      canalEvents.push({ name: e.name || "Canal", time: new Date(s.time), waitHours: wait });
    }
    path.push(s.code);

    const lane = s.lane || laneStatic?.get(laneKey(e));
    if (lane && lane.ownStatus !== "clear") {
      lane.zones.forEach((z) => zonesCrossed.add(z));
      if (lane.ownStatus === "nogo") flags.nogo++;
      pointsToWatch.push({
        kind: "lane",
        id: laneKey(e),
        name: e.name || `${byCode.get(e.from).name} → ${byCode.get(e.to).name}`,
        status: lane.ownStatus,
        eta: new Date(s.time),
        reasons: lane.reasons.filter((r) => r.status !== "info").map((r) => r.text),
      });
    }

    flags[s.result.status]++;
    nodeStatus[s.code] = s.result.status;
    s.result.zones.forEach((z) => zonesCrossed.add(z));
    if (s.result.status !== "clear") {
      pointsToWatch.push({
        kind: "node",
        id: s.code,
        name: byCode.get(s.code).name,
        status: s.result.status,
        eta: new Date(s.time),
        reasons: s.result.reasons.filter((r) => r.status !== "info").map((r) => r.text),
        weather: s.weather
          ? { waveHeightM: s.weather.waveHeightM, windSpeedKn: s.weather.windSpeedKn, source: s.weather.source }
          : undefined,
      });
    }
  }

  const originNode = byCode.get(origin);
  const destNode = byCode.get(destination);

  // Everything needed to rebuild the breakdown exactly later
  const inputsUsed = {
    speedKnots: vessel.speedKnots,
    fuelPerDayTons: vessel.fuelPerDayTons,
    fuelPriceUsdPerTon: fuelPriceOf(ctx),
    dailyCostUsd: dailyCostOf(vessel),
    tollsUsd,
    portCostsUsd: { origin: originNode?.port?.portCostUsd || 0, destination: destNode?.port?.portCostUsd || 0 },
    portWaitHours: { origin: originNode?.port?.avgWaitHours || 0, destination: destNode?.port?.avgWaitHours || 0 },
    sailingHours: Math.round(sailingHours * 10) / 10,
    waitHours: Math.round(waitHours * 10) / 10,
    co2PerTonFuel: CO2_PER_TON_FUEL,
  };
  const b = breakdown(inputsUsed);

  const totalHours = sailingHours + waitHours;
  const eta = new Date(departure.getTime() + totalHours * HOUR_MS);
  const deadline = input.deadline ? new Date(`${input.deadline}T23:59:59Z`) : null;

  return {
    path,
    nodeStatus,
    distanceNm: Math.round(distanceNm),
    sailingHours: inputsUsed.sailingHours,
    waitHours: inputsUsed.waitHours,
    totalHours: Math.round(totalHours * 10) / 10,
    days: Math.round((totalHours / 24) * 10) / 10,
    eta,
    fuelTons: b.fuelTons,
    fuelCostUsd: b.fuelUsd,
    tollUsd: b.tollsUsd,
    estimatedCostUsd: b.totalUsd, // fuel + vessel time + tolls + ports
    co2Tons: b.co2Tons,
    canalsUsed,
    canalEvents,
    zonesCrossed: [...zonesCrossed],
    flags,
    pointsToWatch,
    inputsUsed,
    deadline,
    meetsDeadline: deadline ? eta <= deadline : null,
  };
}