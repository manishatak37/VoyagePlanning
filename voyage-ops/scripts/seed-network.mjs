// Seeds the sea network (ports, waypoints, chokepoints, sea lanes) for Mumbai ↔ Rotterdam
// via Suez AND via the Cape of Good Hope.
//
// Run:          npm run seed
// Full reset:   npm run seed -- --reset   (deletes ALL nodes and edges first)

import mongoose from "mongoose";

const RESET = process.argv.includes("--reset");
const URI = process.env.MONGODB_URI;
const DB_NAME = "voyage-ops";

if (!URI) {
  console.error("❌ MONGODB_URI is missing. Run with: node --env-file=.env.local scripts/seed-network.mjs");
  process.exit(1);
}

/* ---------------- NODES ---------------- */
// location is [longitude, latitude]
const NODES = [
  // Ports
  { code: "INBOM", name: "Mumbai", type: "port", region: "Arabian Sea", lon: 72.84, lat: 18.94,
    port: { unlocode: "INBOM", country: "India", portCostUsd: 45000, avgWaitHours: 24 } },
  { code: "NLRTM", name: "Rotterdam", type: "port", region: "North Sea", lon: 4.05, lat: 51.95,
    port: { unlocode: "NLRTM", country: "Netherlands", portCostUsd: 60000, avgWaitHours: 12 } },

  // Suez route
  { code: "ARAB_SEA_C",      name: "Arabian Sea Central",      type: "waypoint",   region: "Arabian Sea",        lon: 62.0,  lat: 15.0 },
  { code: "SOCOTRA_N",       name: "North of Socotra",         type: "waypoint",   region: "Arabian Sea",        lon: 54.0,  lat: 13.5 },
  { code: "ADEN_E",          name: "Gulf of Aden East",        type: "waypoint",   region: "Gulf of Aden",       lon: 50.0,  lat: 12.8 },
  { code: "ADEN_W",          name: "Gulf of Aden West",        type: "waypoint",   region: "Gulf of Aden",       lon: 45.5,  lat: 12.4 },
  { code: "BAB_S",           name: "Bab-el-Mandeb South",      type: "chokepoint", region: "Bab-el-Mandeb", group: "BAB",  lon: 43.55, lat: 12.45 },
  { code: "BAB_N",           name: "Bab-el-Mandeb North",      type: "chokepoint", region: "Bab-el-Mandeb", group: "BAB",  lon: 43.2,  lat: 12.9 },
  { code: "REDSEA_S",        name: "Red Sea South",            type: "waypoint",   region: "Red Sea",            lon: 41.9,  lat: 14.4 },
  { code: "REDSEA_C",        name: "Red Sea Central",          type: "waypoint",   region: "Red Sea",            lon: 38.6,  lat: 20.5 },
  { code: "REDSEA_N",        name: "Red Sea North",            type: "waypoint",   region: "Red Sea",            lon: 35.2,  lat: 26.0 },
  { code: "SUEZ_GULF",       name: "Gulf of Suez",             type: "waypoint",   region: "Gulf of Suez",       lon: 33.3,  lat: 28.4 },
  { code: "SUEZ_S",          name: "Suez Canal - Suez",        type: "chokepoint", region: "Suez Canal", group: "SUEZ", lon: 32.56, lat: 29.93 },
  { code: "SUEZ_N",          name: "Suez Canal - Port Said",   type: "chokepoint", region: "Suez Canal", group: "SUEZ", lon: 32.31, lat: 31.26 },
  { code: "MED_E",           name: "Eastern Mediterranean",    type: "waypoint",   region: "Mediterranean",      lon: 28.0,  lat: 33.6 },
  { code: "MED_C",           name: "Central Mediterranean",    type: "waypoint",   region: "Mediterranean",      lon: 15.5,  lat: 36.0 },
  { code: "SICILY_CH",       name: "Strait of Sicily",         type: "waypoint",   region: "Mediterranean",      lon: 12.0,  lat: 37.35 },
  { code: "MED_W",           name: "Western Mediterranean",    type: "waypoint",   region: "Mediterranean",      lon: 8.0,   lat: 37.9 },
  { code: "ALBORAN",         name: "Alboran Sea",              type: "waypoint",   region: "Mediterranean",      lon: -2.5,  lat: 36.2 },
  { code: "GIB_E",           name: "Strait of Gibraltar East", type: "chokepoint", region: "Gibraltar", group: "GIB",  lon: -5.2,  lat: 36.0 },
  { code: "GIB_W",           name: "Strait of Gibraltar West", type: "chokepoint", region: "Gibraltar", group: "GIB",  lon: -6.0,  lat: 35.9 },
  { code: "CAPE_ST_VINCENT", name: "Off Cape St. Vincent",     type: "waypoint",   region: "Atlantic (Iberia)",  lon: -9.8,  lat: 36.8 },
  { code: "FINISTERRE",      name: "Off Cape Finisterre",      type: "waypoint",   region: "Atlantic (Iberia)",  lon: -10.2, lat: 43.3 },
  { code: "USHANT",          name: "Off Ushant",               type: "waypoint",   region: "Bay of Biscay",      lon: -5.8,  lat: 48.8 },
  { code: "CHANNEL_C",       name: "English Channel Central",  type: "waypoint",   region: "English Channel",    lon: -1.5,  lat: 50.0 },
  { code: "CHANNEL_E",       name: "English Channel East",     type: "waypoint",   region: "English Channel",    lon: 0.6,   lat: 50.55 },
  { code: "DOVER",           name: "Strait of Dover",          type: "chokepoint", region: "English Channel", group: "DOVER", lon: 1.45, lat: 51.0 },
  { code: "NORTH_SEA_S",     name: "Southern North Sea",       type: "waypoint",   region: "North Sea",          lon: 3.0,   lat: 51.75 },

  // Cape route
  { code: "IND_OCEAN_W",     name: "Western Indian Ocean",     type: "waypoint",   region: "Indian Ocean",       lon: 60.0,  lat: 5.0 },
  { code: "SEYCHELLES_E",    name: "East of Seychelles",       type: "waypoint",   region: "Indian Ocean",       lon: 57.0,  lat: -5.0 },
  { code: "MOZ_N",           name: "Mozambique Channel North", type: "waypoint",   region: "Mozambique Channel", lon: 44.0,  lat: -13.0 },
  { code: "MOZ_S",           name: "Mozambique Channel South", type: "waypoint",   region: "Mozambique Channel", lon: 40.0,  lat: -26.0 },
  { code: "DURBAN_OFF",      name: "Off Durban",               type: "waypoint",   region: "South Africa",       lon: 33.5,  lat: -31.5 },
  { code: "AGULHAS",         name: "Off Agulhas Bank",         type: "waypoint",   region: "South Africa",       lon: 23.0,  lat: -37.0 },
  { code: "CAPE_GH",         name: "Cape of Good Hope",        type: "waypoint",   region: "South Africa", group: "CAPE", lon: 18.0, lat: -35.0 },
  { code: "BENGUELA",        name: "Off Namibia",              type: "waypoint",   region: "South Atlantic",     lon: 12.0,  lat: -25.0 },
  { code: "ANGOLA_W",        name: "Off Angola",               type: "waypoint",   region: "South Atlantic",     lon: 8.0,   lat: -12.0 },
  { code: "GULF_GUINEA_S",   name: "Gulf of Guinea South",     type: "waypoint",   region: "Gulf of Guinea",     lon: 2.0,   lat: -3.0 },
  { code: "LIBERIA_W",       name: "Off Liberia",              type: "waypoint",   region: "West Africa",        lon: -14.0, lat: 4.0 },
  { code: "CAPE_VERDE_E",    name: "East of Cape Verde",       type: "waypoint",   region: "West Africa",        lon: -19.5, lat: 14.5 },
  { code: "CANARIES_W",      name: "West of Canary Islands",   type: "waypoint",   region: "Atlantic (Canaries)", lon: -19.0, lat: 28.5 },
];

/* ---------------- EDGES (sea lanes) ---------------- */
// [from, to, extra]  distanceNm is calculated unless given in extra
const LANES = [
  // Suez route
  ["INBOM", "ARAB_SEA_C"], ["ARAB_SEA_C", "SOCOTRA_N"], ["SOCOTRA_N", "ADEN_E"], ["ADEN_E", "ADEN_W"],
  ["ADEN_W", "BAB_S"],
  ["BAB_S", "BAB_N", { type: "strait", name: "Bab-el-Mandeb", maxDraftM: 30 }],
  ["BAB_N", "REDSEA_S"], ["REDSEA_S", "REDSEA_C"], ["REDSEA_C", "REDSEA_N"], ["REDSEA_N", "SUEZ_GULF"],
  ["SUEZ_GULF", "SUEZ_S"],
  ["SUEZ_S", "SUEZ_N", {
    type: "canal", name: "Suez Canal", distanceNm: 104, transitHours: 14, avgQueueHours: 12,
    tollUsd: 400000, maxDraftM: 20.1,
    geometry: { type: "LineString", coordinates: [[32.56, 29.93], [32.34, 30.6], [32.31, 31.26]] },
  }],
  ["SUEZ_N", "MED_E"], ["MED_E", "MED_C"], ["MED_C", "SICILY_CH"], ["SICILY_CH", "MED_W"], ["MED_W", "ALBORAN"],
  ["ALBORAN", "GIB_E"],
  ["GIB_E", "GIB_W", { type: "strait", name: "Strait of Gibraltar" }],
  ["GIB_W", "CAPE_ST_VINCENT"], ["CAPE_ST_VINCENT", "FINISTERRE"], ["FINISTERRE", "USHANT"],
  ["USHANT", "CHANNEL_C"], ["CHANNEL_C", "CHANNEL_E"],
  ["CHANNEL_E", "DOVER", { type: "strait", name: "Strait of Dover" }],
  ["DOVER", "NORTH_SEA_S"], ["NORTH_SEA_S", "NLRTM"],

  // Cape route
  ["INBOM", "IND_OCEAN_W"], ["IND_OCEAN_W", "SEYCHELLES_E"], ["SEYCHELLES_E", "MOZ_N"], ["MOZ_N", "MOZ_S"],
  ["MOZ_S", "DURBAN_OFF"], ["DURBAN_OFF", "AGULHAS"], ["AGULHAS", "CAPE_GH"], ["CAPE_GH", "BENGUELA"],
  ["BENGUELA", "ANGOLA_W"], ["ANGOLA_W", "GULF_GUINEA_S"], ["GULF_GUINEA_S", "LIBERIA_W"],
  ["LIBERIA_W", "CAPE_VERDE_E"], ["CAPE_VERDE_E", "CANARIES_W"], ["CANARIES_W", "CAPE_ST_VINCENT"],

  // Link between routes (lets a re-plan switch Suez → Cape)
  ["ARAB_SEA_C", "IND_OCEAN_W"],
];

/* ---------------- HELPERS ---------------- */
const pos = Object.fromEntries(NODES.map((n) => [n.code, [n.lon, n.lat]]));

function distanceNm(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const [lo1, la1] = pos[a];
  const [lo2, la2] = pos[b];
  const h =
    Math.sin(r(la2 - la1) / 2) ** 2 +
    Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2;
  return Math.round(2 * Math.asin(Math.sqrt(h)) * 3440.065);
}

function validate() {
  const codes = new Set();
  for (const n of NODES) {
    if (codes.has(n.code)) throw new Error(`Duplicate node code: ${n.code}`);
    codes.add(n.code);
  }
  const pairs = new Set();
  for (const [from, to] of LANES) {
    if (!codes.has(from)) throw new Error(`Edge uses unknown node: ${from}`);
    if (!codes.has(to)) throw new Error(`Edge uses unknown node: ${to}`);
    const key = [from, to].sort().join("|");
    if (pairs.has(key)) throw new Error(`Duplicate edge: ${from} ↔ ${to}`);
    pairs.add(key);
  }
}

function pathDistance(path, edgeDist) {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const d = edgeDist[`${path[i]}|${path[i + 1]}`] ?? edgeDist[`${path[i + 1]}|${path[i]}`];
    if (d == null) throw new Error(`No edge between ${path[i]} and ${path[i + 1]}`);
    total += d;
  }
  return total;
}

/* ---------------- MAIN ---------------- */
async function main() {
  validate();

  await mongoose.connect(URI, { dbName: DB_NAME });
  const db = mongoose.connection.db;
  const nodesCol = db.collection("nodes");
  const edgesCol = db.collection("edges");
  const now = new Date();

  console.log(`🔌 Connected to "${DB_NAME}"`);

  if (RESET) {
    const n = await nodesCol.deleteMany({});
    const e = await edgesCol.deleteMany({});
    console.log(`🧹 Reset: removed ${n.deletedCount} nodes and ${e.deletedCount} edges`);
  }

  // Indexes
  await nodesCol.createIndex({ code: 1 }, { unique: true });
  await nodesCol.createIndex({ location: "2dsphere" });
  await edgesCol.createIndex({ from: 1, to: 1 }, { unique: true });

  // Nodes: upsert by code. Weather/risk/status are only set on first insert,
  // so re-running the seed never wipes fetched data or what-if closures.
  const nodeOps = NODES.map(({ lon, lat, port, group, ...n }) => ({
    updateOne: {
      filter: { code: n.code },
      update: {
        $set: {
          ...n,
          ...(group ? { group } : {}),
          ...(port ? { port } : {}),
          location: { type: "Point", coordinates: [lon, lat] },
          updatedAt: now,
        },
        $setOnInsert: {
          status: "open",
          staticRisk: { piracy: 0, geopolitical: 0 },
          risk: { weather: 0, piracy: 0, traffic: 0, delay: 0, total: 0 },
          forecast: [],
          createdAt: now,
        },
      },
      upsert: true,
    },
  }));
  const nodeRes = await nodesCol.bulkWrite(nodeOps);

  // Edges: upsert by from/to. "active" only set on first insert (keeps what-if closures).
  const edgeDist = {};
  const edgeOps = LANES.map(([from, to, extra = {}]) => {
    const dist = extra.distanceNm ?? distanceNm(from, to);
    edgeDist[`${from}|${to}`] = dist;
    return {
      updateOne: {
        filter: { from, to },
        update: {
          $set: {
            from,
            to,
            type: "sea",
            avgQueueHours: 0,
            tollUsd: 0,
            bidirectional: true,
            ...extra,
            distanceNm: dist,
            updatedAt: now,
          },
          $setOnInsert: { active: true, createdAt: now },
        },
        upsert: true,
      },
    };
  });
  const edgeRes = await edgesCol.bulkWrite(edgeOps);

  // Summary
  console.log(`📍 Nodes: ${nodeRes.upsertedCount} inserted, ${nodeRes.modifiedCount} updated (total ${NODES.length})`);
  console.log(`🌊 Edges: ${edgeRes.upsertedCount} inserted, ${edgeRes.modifiedCount} updated (total ${LANES.length})`);

  const suez = ["INBOM", "ARAB_SEA_C", "SOCOTRA_N", "ADEN_E", "ADEN_W", "BAB_S", "BAB_N", "REDSEA_S", "REDSEA_C",
    "REDSEA_N", "SUEZ_GULF", "SUEZ_S", "SUEZ_N", "MED_E", "MED_C", "SICILY_CH", "MED_W", "ALBORAN", "GIB_E", "GIB_W",
    "CAPE_ST_VINCENT", "FINISTERRE", "USHANT", "CHANNEL_C", "CHANNEL_E", "DOVER", "NORTH_SEA_S", "NLRTM"];
  const cape = ["INBOM", "IND_OCEAN_W", "SEYCHELLES_E", "MOZ_N", "MOZ_S", "DURBAN_OFF", "AGULHAS", "CAPE_GH",
    "BENGUELA", "ANGOLA_W", "GULF_GUINEA_S", "LIBERIA_W", "CAPE_VERDE_E", "CANARIES_W", "CAPE_ST_VINCENT",
    "FINISTERRE", "USHANT", "CHANNEL_C", "CHANNEL_E", "DOVER", "NORTH_SEA_S", "NLRTM"];
  const s = pathDistance(suez, edgeDist);
  const c = pathDistance(cape, edgeDist);
  console.log(`🧭 Check: Mumbai → Rotterdam via Suez ≈ ${s.toLocaleString()} nm, via Cape ≈ ${c.toLocaleString()} nm (×${(c / s).toFixed(2)})`);
  console.log("✅ Done");
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());