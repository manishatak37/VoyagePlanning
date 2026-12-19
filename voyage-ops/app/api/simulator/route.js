import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import Voyage from "@/models/Voyage";
import Vessel from "@/models/Vessel";
import Node from "@/models/Node";
import Edge from "@/models/Edge";
import { pickSelectedRoute } from "@/lib/voyageView";
import { loadNodeMap } from "@/lib/activeRoute";
import { boxToPolygon } from "@/lib/disruptions";
import { runSimulation } from "@/lib/simulator";

export const maxDuration = 120; // two full pipeline runs

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const todayYmd = () => new Date().toISOString().slice(0, 10);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/* GET: everything the form needs */
export async function GET() {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    await connectDB();

    const filter = { status: { $ne: "Cancelled" }, "routeOptions.0": { $exists: true } };
    if (user.role === "Planner") filter.createdBy = user.id;

    const [voyages, vessels, nodes, lanes] = await Promise.all([
      Voyage.find(filter).sort({ updatedAt: -1 }).limit(50).select("voyageNo status routeOptions._id routeOptions.path routeOptions.recommended selectedRouteId").lean(),
      Vessel.find({ isActive: { $ne: false } }).select("name type").sort({ name: 1 }).lean(),
      Node.find({}).select("code name type location").lean(),
      Edge.find({ type: { $in: ["canal", "strait"] } }).select("from to name type").lean(),
    ]);

    const ends = await loadNodeMap(
      voyages.flatMap((v) => {
        const p = pickSelectedRoute(v)?.path || [];
        return p.length ? [p[0], p[p.length - 1]] : [];
      })
    );

    const points = nodes
      .filter((n) => n.location?.coordinates?.length === 2)
      .map((n) => ({ code: n.code, name: n.name, type: n.type, lat: n.location.coordinates[1], lng: n.location.coordinates[0] }));

    return NextResponse.json({
      voyages: voyages.map((v) => {
        const p = pickSelectedRoute(v)?.path || [];
        return { _id: String(v._id), voyageNo: v.voyageNo, status: v.status, route: `${ends[p[0]]?.name || p[0]} → ${ends[p[p.length - 1]]?.name || p[p.length - 1]}` };
      }),
      vessels: vessels.map((v) => ({ _id: String(v._id), name: v.name, type: v.type })),
      ports: points.filter((p) => p.type === "port"),
      closable: [
        ...lanes.map((l) => ({ key: `lane:${l.from}>${l.to}`, kind: "lane", from: l.from, to: l.to, name: l.name || `${l.from} – ${l.to}`, group: "Canals & straits" })),
        ...points.filter((p) => p.type === "chokepoint").map((p) => ({ key: `node:${p.code}`, kind: "node", code: p.code, name: p.name, group: "Chokepoints" })),
        ...points.filter((p) => p.type === "port").map((p) => ({ key: `node:${p.code}`, kind: "node", code: p.code, name: p.name, group: "Ports" })),
      ],
      points,
    });
  } catch (e) {
    console.error("Simulator options failed:", e);
    return bad("Couldn't load the simulator", 500);
  }
}

/* POST { voyageId } or { trip: {...} },  scenario: {...} */
export async function POST(req) {
  try {
    const { user, error } = await requireRole("Planner", "Admin");
    if (error) return error;
    await connectDB();
    const body = await req.json().catch(() => ({}));

    /* ① The "today" setup */
    let base;
    if (body.voyageId) {
      if (!mongoose.isValidObjectId(body.voyageId)) return bad("Invalid voyage");
      const v = await Voyage.findById(body.voyageId).lean();
      if (!v) return bad("Voyage not found", 404);
      if (user.role === "Planner" && String(v.createdBy) !== user.id) return bad("You can only simulate your own voyages", 403);
      const sel = pickSelectedRoute(v);
      if (!sel?.path?.length) return bad("This voyage has no routes yet. Run it to Cost & ETA first.", 422);
      const dep = ymd(v.departureDate);
      base = {
        title: "What-if",
        vessel: String(v.vessel),
        origin: sel.path[0],
        destination: sel.path[sel.path.length - 1],
        departureDate: dep < todayYmd() ? todayYmd() : dep,
        deadline: v.deadline ? ymd(v.deadline) : null,
        cargo: v.cargo || {},
        priority: v.priority || "Balanced",
        fuelPriceUsdPerTon: Number(v.fuelPriceUsdPerTon ?? sel.inputsUsed?.fuelPriceUsdPerTon ?? 600),
      };
    } else {
      const t = body.trip || {};
      if (!mongoose.isValidObjectId(t.vessel)) return bad("Choose a vessel");
      if (!t.origin || !t.destination || t.origin === t.destination) return bad("Choose two different ports");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.departureDate || "") || t.departureDate < todayYmd()) return bad("Choose a departure date from today onwards");
      const fuel = Number(t.fuelPriceUsdPerTon) || 600;
      if (fuel < 100 || fuel > 3000) return bad("Fuel price must be between $100 and $3,000 per ton");
      base = {
        title: "What-if",
        vessel: t.vessel,
        origin: String(t.origin).toUpperCase(),
        destination: String(t.destination).toUpperCase(),
        departureDate: t.departureDate,
        deadline: null,
        cargo: {},
        priority: "Balanced",
        fuelPriceUsdPerTon: fuel,
      };
    }

    /* ② The what-ifs */
    const sc = body.scenario || {};
    const scenario = {
      closeLanes: (Array.isArray(sc.closeLanes) ? sc.closeLanes : []).slice(0, 10).map((l) => ({ from: String(l.from).toUpperCase(), to: String(l.to).toUpperCase() })),
      closeNodes: (Array.isArray(sc.closeNodes) ? sc.closeNodes : []).slice(0, 10).map((c) => String(c).toUpperCase()),
      zones: [],
      fuelPct: clamp(Number(sc.fuelPct) || 0, -50, 200),
      delayDays: clamp(Math.round(Number(sc.delayDays) || 0), 0, 30),
    };
    if (sc.zone) {
      const { type, box = {} } = sc.zone;
      const [s, w, n, e] = [box.south, box.west, box.north, box.east].map(Number);
      if (!["Storm", "Conflict", "Piracy"].includes(type)) return bad("Choose a risk area type");
      if (![s, w, n, e].every(Number.isFinite) || n <= s || e <= w) return bad("Draw the risk area on the map (click two corners)");
      scenario.zones.push({ type, severity: 8, name: `What-if ${type.toLowerCase()}`, area: boxToPolygon({ south: s, west: w, north: n, east: e }) });
    }
    const nothing = !scenario.closeLanes.length && !scenario.closeNodes.length && !scenario.zones.length && !scenario.fuelPct && !scenario.delayDays;
    if (nothing) return bad("Pick at least one what-if");

    /* ③ Run both and compare */
    const result = await runSimulation(base, scenario);
    if (!result.baseline.options.length) return bad(result.baseline.blocked || "No route found for this trip even without changes.", 422);
    return NextResponse.json(result);
  } catch (e) {
    console.error("Simulation failed:", e);
    return bad(e?.name === "PipelineError" ? e.message : "The simulation failed. Try again.", e?.status || 500);
  }
}