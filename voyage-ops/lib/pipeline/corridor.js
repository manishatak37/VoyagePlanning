import { buildGraph, dijkstra, pathTo } from "./graph";

/**
 * Keeps only nodes that are a reasonable detour by SEA (not straight line):
 *   dist(origin → N) + dist(N → destination) ≤ detourRatio × shortest route
 * Also estimates when the ship reaches each node.
 */
export function findCorridor({ nodes, edges, origin, destination, speedKnots, departure, detourRatio = 2.0 }) {
  const { adj, radj } = buildGraph(nodes, edges);

  const fromOrigin = dijkstra(adj, origin);
  const toDest = dijkstra(radj, destination);

  const shortest = fromOrigin.dist.get(destination);
  if (shortest == null) return { ok: false };

  const limit = shortest * detourRatio;
  const corridor = [];

  for (const [code, dO] of fromOrigin.dist) {
    const dD = toDest.dist.get(code);
    if (dD == null) continue;
    if (dO + dD <= limit + 1e-6) {
      const etaHours = dO / speedKnots;
      corridor.push({
        code,
        distFromOriginNm: Math.round(dO),
        distToDestNm: Math.round(dD),
        etaHours,
        eta: new Date(departure.getTime() + etaHours * 3600 * 1000),
      });
    }
  }

  corridor.sort((a, b) => a.distFromOriginNm - b.distFromOriginNm);

  return {
    ok: true,
    shortestNm: Math.round(shortest),
    limitNm: Math.round(limit),
    detourRatio,
    shortestPath: pathTo(fromOrigin.prev, origin, destination),
    nodes: corridor,
  };
}