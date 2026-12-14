// STEP 3: Risk check: apply the planner rules to every corridor node and lane
import { loadStageContext, PipelineError, toMapNode, toMapEdge, toMapZone } from "./context";
import { checkNode, checkLane, vesselLimits, ROUTE_ALLOWED, STATUS_RANK } from "./rules";
import { weatherAt } from "./weather";
import { buildGraph, dijkstra } from "./graph";
import { pointInPolygon } from "@/lib/geo";

const STALE_HOURS = 3;

export async function runRisk(input) {
  const ctx = await loadStageContext(input);
  const { now, vessel, nodes, edges, zones, corridor, corridorInfo, corridorNodes, origin, destination, warnings } = ctx;
  const limits = vesselLimits(vessel);

  /* Weather must already be cached by step 2 */
  const withData = corridorNodes.filter((n) => n.forecast?.length);
  if (!withData.length) throw new PipelineError("No weather data yet. Run the data step first.", 409);

  const oldest = Math.min(...withData.map((n) => new Date(n.risk?.fetchedAt || 0).getTime()));
  const hoursOld = Math.round((now - oldest) / 3600000);
  if (hoursOld > STALE_HOURS) warnings.push(`Weather data is about ${hoursOld} hours old. Re-run the analysis to refresh it.`);

  /* ① Nodes */
  const nodeResults = {};
  for (const c of corridor.nodes) {
    const n = ctx.byCode.get(c.code);
    const weather = weatherAt(n.forecast, c.eta);
    nodeResults[c.code] = {
      ...checkNode({ node: n, weather, eta: c.eta, zones, limits, isEndpoint: c.code === origin || c.code === destination }),
      weatherAtEta: weather,
      eta: c.eta,
      distFromOriginNm: c.distFromOriginNm,
    };
  }

  /* ② Lanes inside the corridor */
  const corridorEdges = edges.filter((e) => corridorInfo.has(e.from) && corridorInfo.has(e.to));
  const laneResults = {};
  for (const e of corridorEdges) {
    laneResults[`${e.from}|${e.to}`] = checkLane({
      edge: e,
      fromNode: ctx.byCode.get(e.from),
      toNode: ctx.byCode.get(e.to),
      zones,
      limits,
      fromResult: nodeResults[e.from],
      toResult: nodeResults[e.to],
    });
  }

  /* ③ Counts */
  const count = (list) => list.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), { clear: 0, caution: 0, avoid: 0, nogo: 0 });
  const nodeCounts = count(Object.values(nodeResults));
  const laneCounts = count(Object.values(laneResults).map((l) => ({ status: l.ownStatus })));

  /* ④ Flagged list (worst first) */
  const flagged = [
    ...Object.entries(nodeResults)
      .filter(([, r]) => r.status !== "clear")
      .map(([code, r]) => ({
        kind: "node",
        id: code,
        name: ctx.byCode.get(code).name,
        status: r.status,
        reasons: r.reasons.filter((x) => x.status !== "info").map((x) => x.text),
        eta: r.eta,
        distFromOriginNm: r.distFromOriginNm,
      })),
    ...Object.entries(laneResults)
      .filter(([, l]) => l.ownStatus !== "clear")
      .map(([key, l]) => {
        const [from, to] = key.split("|");
        const e = corridorEdges.find((x) => x.from === from && x.to === to);
        return {
          kind: "lane",
          id: key,
          name: e?.name || `${ctx.byCode.get(from).name} → ${ctx.byCode.get(to).name}`,
          status: l.ownStatus,
          reasons: l.reasons.filter((x) => x.status !== "info").map((x) => x.text),
          distFromOriginNm: Math.min(nodeResults[from]?.distFromOriginNm ?? 0, nodeResults[to]?.distFromOriginNm ?? 0),
        };
      }),
  ].sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status] || a.distFromOriginNm - b.distFromOriginNm);

  /* ⑤ Outlook: can a route exist under each rule set? (quick distance-only check) */
  const outlook = {};
  for (const [label, modes] of [["Safest", "Safest"], ["Fastest / Cheapest", "Fastest"]]) {
    const allowed = new Set(ROUTE_ALLOWED[modes]);
    const okNode = (code) => allowed.has(nodeResults[code]?.status);
    const gNodes = corridorNodes.filter((n) => okNode(n.code)).map((n) => ({ code: n.code, status: "open" }));
    const gEdges = corridorEdges.filter((e) => allowed.has(laneResults[`${e.from}|${e.to}`].ownStatus) && okNode(e.from) && okNode(e.to));
    const { adj } = buildGraph(gNodes, gEdges, { skipClosed: false });
    const d = dijkstra(adj, origin).dist.get(destination);
    outlook[label] = d == null ? { possible: false } : { possible: true, distanceNm: Math.round(d) };
  }
  if (!outlook.Safest.possible && outlook["Fastest / Cheapest"].possible) {
    warnings.push("No route avoids every piracy zone and No-go area. The Safest option will use the route with the least risk.");
  }
  if (!outlook["Fastest / Cheapest"].possible) {
    warnings.push("Every route is blocked by a No-go area. Check closures and storm zones, or change the departure date.");
  }

  const seasonal = Object.values(nodeResults).filter((r) => r.weatherAtEta && r.weatherAtEta.source !== "forecast").length;
  if (seasonal) warnings.push(`${seasonal} nodes use seasonal estimates, so weather there can give Caution but never No-go.`);

  /* ⑥ Response for map + panel */
  const outNodes = nodes.map((n) => {
    const base = toMapNode(n, ctx);
    const r = nodeResults[n.code];
    if (!r) return base;
    return {
      ...base,
      riskStatus: r.status,
      reasons: r.reasons,
      zones: r.zones,
      eta: r.eta,
      distFromOriginNm: r.distFromOriginNm,
      weatherAtEta: r.weatherAtEta,
      extraHours: r.extraHours,
    };
  });

  const outEdges = edges.map((e) => {
    const base = toMapEdge(e, ctx);
    const l = laneResults[`${e.from}|${e.to}`];
    return l ? { ...base, riskStatus: l.status, ownStatus: l.ownStatus, reasons: l.reasons, extraHours: l.extraHours } : base;
  });

  const riskZones = zones.map((z) =>
    toMapZone(z, corridorNodes.filter((n) => pointInPolygon(n.location.coordinates, z.area.coordinates[0])).map((n) => n.code))
  );

  return {
    generatedAt: now,
    setup: {
      origin,
      destination,
      departure: ctx.departure,
      vessel: { _id: vessel._id, name: vessel.name, type: vessel.type, speedKnots: vessel.speedKnots },
    },
    limits,
    nodes: outNodes,
    edges: outEdges,
    riskZones,
    // for step 4: compact results by id
    nodeStatus: Object.fromEntries(Object.entries(nodeResults).map(([k, r]) => [k, r.status])),
    laneStatus: Object.fromEntries(Object.entries(laneResults).map(([k, l]) => [k, l.ownStatus])),
    counts: { nodes: nodeCounts, lanes: laneCounts },
    flagged,
    outlook,
    dataAgeHours: hoursOld,
    warnings,
  };
}