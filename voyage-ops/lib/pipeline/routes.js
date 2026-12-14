// STEP 4: Route generation: Fastest, Safest, Cheapest
import { loadStageContext, PipelineError, toMapNode, toMapEdge, toMapZone } from "./context";
import { vesselLimits, checkLane, zonesAtPoint } from "./rules";
import { buildGraph } from "./graph";
import { searchRoute, summarizeRoute, laneKey } from "./routing";
import { pointInPolygon } from "@/lib/geo";

const MODES = ["Fastest", "Safest", "Cheapest"];
const BALANCED_MAX_EXTRA = 0.15; // Balanced → Safest if at most 15% slower than Fastest
const PRIORITY_TO_MODE = { Time: "Fastest", Cost: "Cheapest", Safety: "Safest" };

export async function runRoutes(input) {
  const ctx = await loadStageContext(input);
  const { now, vessel, nodes, edges, zones, corridorInfo, corridorNodes, origin, destination, warnings } = ctx;
  const limits = vesselLimits(vessel);

  if (!corridorNodes.some((n) => n.forecast?.length)) {
    throw new PipelineError("No weather data yet. Run the Data step first.", 409);
  }

  /* Graph + rules that don't depend on time */
  const corridorEdges = edges.filter((e) => corridorInfo.has(e.from) && corridorInfo.has(e.to));
  const nodeZones = new Map(corridorNodes.map((n) => [n.code, zonesAtPoint(n.location.coordinates, zones)]));
  const laneStatic = new Map(
    corridorEdges.map((e) => [
      laneKey(e),
      checkLane({ edge: e, fromNode: ctx.byCode.get(e.from), toNode: ctx.byCode.get(e.to), zones, limits }),
    ])
  );
  const { adj } = buildGraph(corridorNodes, corridorEdges);
  const search = (mode, opts = {}) => searchRoute({ ctx, adj, mode, limits, nodeZones, laneStatic, ...opts });

  /* Run the 3 searches */
  const found = {};
  for (const m of MODES) found[m] = search(m);

  if (!found.Fastest && !found.Cheapest) {
    throw new PipelineError("All routes are blocked by No-go areas. Check closures and storm zones, or change the departure date.", 422);
  }

  let safestFallback = false;
  if (!found.Safest) {
    found.Safest = search("Safest", { penalize: true });
    safestFallback = !!found.Safest;
    if (safestFallback) warnings.push("No route avoids every piracy zone. The Safest option shows the least-risk route instead.");
  }

  /* Summarise + merge identical paths (e.g. Fastest = Cheapest) */
  const options = [];
  for (const m of MODES) {
    if (!found[m]) continue;
    const s = summarizeRoute(found[m], ctx, laneStatic);
    const key = s.path.join(">");
    const same = options.find((o) => o.key === key);
    if (same) same.labels.push(m);
    else options.push({ key, labels: [m], ...s });
  }
  options.forEach((o, i) => {
    o.id = `route-${i + 1}`;
    o.fallback = safestFallback && o.labels.includes("Safest");
  });

  /* Recommended route from step 1 priority */
  const priority = input.priority || "Balanced";
  const byLabel = (l) => options.find((o) => o.labels.includes(l));
  const fastest = byLabel("Fastest");
  const safest = byLabel("Safest");

  let recMode = PRIORITY_TO_MODE[priority];
  let reason;
  if (recMode) {
    reason = `Matches your priority (${recMode}).`;
  } else {
    const extra = fastest && safest ? (safest.totalHours - fastest.totalHours) / fastest.totalHours : 0;
    const pct = Math.round(extra * 100);
    if (safest && !safestFallback && extra <= BALANCED_MAX_EXTRA) {
      recMode = "Safest";
      reason = extra <= 0 ? "The safest route is also the quickest." : `Balanced priority: Safest adds only ${pct}% time over Fastest (limit ${BALANCED_MAX_EXTRA * 100}%).`;
    } else {
      recMode = "Fastest";
      reason = safestFallback
        ? "Balanced priority: no fully safe route exists, so the quickest route is recommended."
        : `Balanced priority: Safest adds ${pct}% time over Fastest (more than ${BALANCED_MAX_EXTRA * 100}%), so Fastest is recommended.`;
    }
  }
  const recommended = byLabel(recMode) || options[0];
  options.forEach((o) => (o.recommended = o === recommended));
  options.sort((a, b) => (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0));

  /* Deadline warning */
  const late = options.filter((o) => o.meetsDeadline === false);
  if (late.length) warnings.push(`${late.map((o) => o.labels.join(" & ")).join(", ")} would arrive after your deadline.`);

  /* Map data */
  const outNodes = nodes.map((n) => toMapNode(n, ctx));
  const outEdges = edges.map((e) => toMapEdge(e, ctx));
  const riskZones = zones.map((z) =>
    toMapZone(z, corridorNodes.filter((n) => pointInPolygon(n.location.coordinates, z.area.coordinates[0])).map((n) => n.code))
  );

  return {
    generatedAt: now,
    setup: {
      origin,
      destination,
      departure: ctx.departure,
      deadline: input.deadline || null,
      priority,
      vessel: { _id: vessel._id, name: vessel.name, type: vessel.type, speedKnots: vessel.speedKnots, fuelPerDayTons: vessel.fuelPerDayTons },
      fuelPriceUsdPerTon: Number(input.fuelPriceUsdPerTon) || 600,
    },
    options,
    recommendation: { id: recommended.id, mode: recMode, reason },
    nodes: outNodes,
    edges: outEdges,
    riskZones,
    warnings,
  };
}