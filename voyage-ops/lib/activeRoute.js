import Node from "@/models/Node";

const R_NM = 3440.065;
const isObjectId = (s) => /^[a-f0-9]{24}$/i.test(String(s));
const rad = (d) => (d * Math.PI) / 180;

// Sea distance between two points (nautical miles)
function nm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
}

function latLngOf(n) {
  const c = n.location?.coordinates;
  if (Array.isArray(c) && c.length === 2) return { lat: c[1], lng: c[0] };
  if (n.lat != null && (n.lon ?? n.lng) != null) return { lat: n.lat, lng: n.lon ?? n.lng };
  return null;
}

/* { "<id or code>": { name, code, kind, lat, lng } } */
export async function loadNodeMap(refs = []) {
  const all = [...new Set(refs.map(String))];
  if (!all.length) return {};
  const ids = all.filter(isObjectId);
  const codes = all.filter((r) => !isObjectId(r));
  const docs = await Node.find({ $or: [{ _id: { $in: ids } }, { code: { $in: codes } }] })
    .select("name code type location lat lon lng")
    .lean();
  const map = {};
  for (const n of docs) {
    const ll = latLngOf(n);
    if (!ll) continue;
    const info = { name: n.name, code: n.code, kind: n.type, ...ll };
    map[String(n._id)] = info;
    if (n.code) map[n.code] = info;
  }
  return map;
}

/**
 * Copy of a route that the ship follows, with a planned time at EVERY point.
 * departedAt = the time the first point starts from (we pass the planned departure).
 * Times between points are spread by distance.
 */
export async function buildActiveRoute(voyage, route, { departedAt, by = null, reason = "Approved route", version = 1 } = {}) {
  const dep = new Date(departedAt || voyage.departureDate);
  const shift = dep.getTime() - new Date(voyage.departureDate).getTime(); // 0 when we pass the planned departure
  const shifted = (d) => (d ? new Date(new Date(d).getTime() + shift) : null);

  const arrivalEta = shifted(route.eta) || new Date(dep.getTime() + (route.durationHours || 0) * 3600000);
  const berthEta = shifted(route.berthEta) || arrivalEta;

  const path = (route.path || []).map(String);
  const nodes = await loadNodeMap(path);
  const flags = Object.fromEntries((route.pointsToWatch || []).map((p) => [String(p.ref), p.status]));

  // distance travelled up to each point
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    const a = nodes[path[i - 1]];
    const b = nodes[path[i]];
    cum.push(cum[i - 1] + (a && b ? nm(a, b) : 0));
  }
  const total = cum[cum.length - 1] || 0;
  const span = arrivalEta.getTime() - dep.getTime();

  const schedule = path.map((ref, i) => {
    const n = nodes[ref] || {};
    const frac = total ? cum[i] / total : path.length > 1 ? i / (path.length - 1) : 0;
    return {
      node: ref,
      name: n.name || ref,
      kind: n.kind || null,
      lat: n.lat ?? null,
      lng: n.lng ?? null,
      eta: new Date(dep.getTime() + frac * span),
      flag: flags[ref] || null,
    };
  });

  return {
    sourceRouteId: route._id || null,
    labels: route.labels || [],
    path,
    canalsUsed: route.canalsUsed || [],
    distanceNm: route.distanceNm,
    durationHours: route.durationHours,
    totalCostUsd: route.totalCostUsd,
    co2Tons: route.co2Tons,
    departedAt: dep,
    arrivalEta,
    berthEta,
    schedule,
    version,
    setAt: new Date(),
    setBy: by,
    reason,
  };
}