const R_NM = 3440.065;
const rad = (d) => (d * Math.PI) / 180;

/* Straight-line sea distance between two [lng, lat] points, in nautical miles */
export function distanceNm(a, b) {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * R_NM * Math.asin(Math.sqrt(h)));
}

const num = (v) => (v === "" || v == null ? null : Number(v));
function inRange(errors, key, v, min, max, required = true) {
  if (v == null) {
    if (required) errors[key] = "Required";
    return;
  }
  if (!Number.isFinite(v) || v < min || v > max) errors[key] = `Must be between ${min} and ${max}`;
}

/* ---------- Vessel ---------- */
export function validateVessel(b, { types, statuses, imoIsNumber, dailyCostByType = {} }) {
  const errors = {};
  const name = String(b.name || "").trim().slice(0, 80);
  if (name.length < 2) errors.name = "At least 2 characters";

  const imoStr = String(b.imo || "").trim();
  if (!/^\d{7}$/.test(imoStr)) errors.imo = "IMO is 7 digits";

  if (types.length && !types.includes(b.type)) errors.type = "Choose a type";
  if (statuses.length && !statuses.includes(b.status)) errors.status = "Choose a status";

  const d = {
    dwt: num(b.dwt),
    draftM: num(b.draftM),
    maxSafeWaveM: num(b.maxSafeWaveM),
    speedKnots: num(b.speedKnots),
    fuelPerDayTons: num(b.fuelPerDayTons),
    dailyCostUsd: num(b.dailyCostUsd),
  };
  inRange(errors, "dwt", d.dwt, 100, 500000);
  inRange(errors, "draftM", d.draftM, 1, 30);
  inRange(errors, "maxSafeWaveM", d.maxSafeWaveM, 1, 20);
  inRange(errors, "speedKnots", d.speedKnots, 5, 30);
  inRange(errors, "fuelPerDayTons", d.fuelPerDayTons, 1, 300);
  inRange(errors, "dailyCostUsd", d.dailyCostUsd, 0, 1000000, false);

  return {
    errors,
    data: {
      name,
      imo: imoIsNumber ? Number(imoStr) : imoStr,
      type: b.type,
      status: b.status,
      isActive: b.isActive !== false,
      ...d,
      dailyCostUsd: d.dailyCostUsd ?? dailyCostByType[b.type] ?? 20000,
    },
  };
}

/* ---------- Node (port / waypoint / chokepoint) ---------- */
export function validateNode(b, { types, isNew }) {
  const errors = {};
  const code = String(b.code || "").trim().toUpperCase();
  if (isNew && !/^[A-Z0-9_]{2,16}$/.test(code)) errors.code = "2–16 letters, numbers or _ (e.g. SGSIN)";

  const name = String(b.name || "").trim().slice(0, 80);
  if (name.length < 2) errors.name = "At least 2 characters";
  if (!types.includes(b.type)) errors.type = "Choose a type";

  const lat = num(b.lat);
  const lng = num(b.lng);
  inRange(errors, "lat", lat, -85, 85);
  inRange(errors, "lng", lng, -180, 180);

  const status = b.status === "closed" ? "closed" : "open";
  const data = {
    name,
    type: b.type,
    region: String(b.region || "").trim().slice(0, 60),
    location: { type: "Point", coordinates: [lng, lat] },
    status,
    closedReason: status === "closed" ? String(b.closedReason || "Closed by Admin").trim().slice(0, 200) : "",
  };
  if (isNew) data.code = code;

  if (b.type === "port") {
    const portCostUsd = num(b.portCostUsd);
    const avgWaitHours = num(b.avgWaitHours);
    inRange(errors, "portCostUsd", portCostUsd, 0, 1000000, false);
    inRange(errors, "avgWaitHours", avgWaitHours, 0, 500, false);
    data.port = {
      unlocode: String(b.unlocode || "").trim().toUpperCase().slice(0, 5),
      country: String(b.country || "").trim().slice(0, 60),
      portCostUsd: portCostUsd ?? 0,
      avgWaitHours: avgWaitHours ?? 0,
    };
  }
  return { errors, data };
}

/* ---------- Edge (sea lane) ---------- */
export function validateEdge(b, { types, isNew }) {
  const errors = {};
  const from = String(b.from || "").toUpperCase();
  const to = String(b.to || "").toUpperCase();
  if (isNew) {
    if (!from) errors.from = "Choose a point";
    if (!to) errors.to = "Choose a point";
    if (from && from === to) errors.to = "Must be different from 'From'";
  }
  if (!types.includes(b.type)) errors.type = "Choose a type";

  const distance = num(b.distanceNm);
  inRange(errors, "distanceNm", distance, 1, 15000);

  const special = b.type === "canal" || b.type === "strait";
  const d = {
    transitHours: num(b.transitHours),
    avgQueueHours: num(b.avgQueueHours),
    tollUsd: num(b.tollUsd),
    maxDraftM: num(b.maxDraftM),
  };
  if (special) {
    inRange(errors, "transitHours", d.transitHours, 0, 200, false);
    inRange(errors, "avgQueueHours", d.avgQueueHours, 0, 500, false);
    inRange(errors, "tollUsd", d.tollUsd, 0, 5000000, false);
    inRange(errors, "maxDraftM", d.maxDraftM, 1, 30, false);
  }

  const active = b.active !== false;
  const data = {
    type: b.type,
    name: String(b.name || "").trim().slice(0, 80),
    distanceNm: distance,
    bidirectional: b.bidirectional !== false,
    active,
    blockedReason: active ? "" : String(b.blockedReason || "Closed by Admin").trim().slice(0, 200),
    transitHours: special ? d.transitHours : null,
    avgQueueHours: special ? d.avgQueueHours ?? 0 : 0,
    tollUsd: special ? d.tollUsd ?? 0 : 0,
    maxDraftM: special ? d.maxDraftM : null,
  };
  if (isNew) Object.assign(data, { from, to });
  return { errors, data };
}