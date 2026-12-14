// Sea network as a graph + Dijkstra shortest path.
// Reused later by route generation (step 4) and What-If.

export class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(item) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Builds adjacency lists from nodes + edges.
 * Skips inactive edges and edges touching closed nodes.
 * adj  = forward graph, radj = reversed graph (for "distance TO destination")
 */
export function buildGraph(nodes, edges, { skipClosed = true } = {}) {
  const nodeMap = new Map(nodes.map((n) => [n.code, n]));
  const usable = (code) => {
    const n = nodeMap.get(code);
    return !!n && (!skipClosed || n.status !== "closed");
  };

  const adj = new Map();
  const radj = new Map();
  const add = (m, a, b, edge) => {
    if (!m.has(a)) m.set(a, []);
    m.get(a).push({ to: b, edge });
  };

  for (const e of edges) {
    if (e.active === false) continue;
    if (!usable(e.from) || !usable(e.to)) continue;
    add(adj, e.from, e.to, e);
    add(radj, e.to, e.from, e);
    if (e.bidirectional !== false) {
      add(adj, e.to, e.from, e);
      add(radj, e.from, e.to, e);
    }
  }
  return { nodeMap, adj, radj };
}

/** Dijkstra from one source. weightFn(edge) returns the cost of using that edge. */
export function dijkstra(adj, source, weightFn = (e) => e.distanceNm) {
  const dist = new Map([[source, 0]]);
  const prev = new Map();
  const done = new Set();
  const heap = new MinHeap();
  heap.push([0, source]);

  while (heap.size) {
    const [d, u] = heap.pop();
    if (done.has(u)) continue;
    done.add(u);
    for (const { to, edge } of adj.get(u) || []) {
      const w = weightFn(edge);
      if (!(w >= 0)) continue; // skip invalid / negative weights
      const nd = d + w;
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, { from: u, edge });
        heap.push([nd, to]);
      }
    }
  }
  return { dist, prev };
}

/** Rebuild the node path from Dijkstra's prev map. Returns [] if unreachable. */
export function pathTo(prev, source, target) {
  if (source === target) return [source];
  if (!prev.has(target)) return [];
  const path = [target];
  let cur = target;
  while (cur !== source) {
    const step = prev.get(cur);
    if (!step) return [];
    cur = step.from;
    path.unshift(cur);
  }
  return path;
}