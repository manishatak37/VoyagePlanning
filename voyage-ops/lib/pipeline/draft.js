// Shared by POST / PATCH / GET /api/voyages
import mongoose from "mongoose";
import { runCost } from "./cost";
import { breakdown, deadlineGap, costPerTon } from "./costing";
import { routeKey, normalizeDecision } from "./tradeoffs";
import { sanitizeDecision } from "./decision";

const HOUR_MS = 3600 * 1000;
const STORED_FIELDS = [
  "labels", "recommended", "fallback", "path", "distanceNm", "durationHours", "eta", "berthEta",
  "totalCostUsd", "co2Tons", "canalsUsed", "zonesCrossed", "flags", "meetsDeadline",
  "pointsToWatch", "inputsUsed", "computedAt",
];

const toDate = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00Z`) : null);
const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

/** Re-run step 5 on the server, then build the voyage fields to save */
export async function buildDraftFields(input) {
  const cost = await runCost(input); // validates setup + re-checks every path

  const routeOptions = cost.options.map((o) => {
    const r = { _id: new mongoose.Types.ObjectId() };
    for (const f of STORED_FIELDS) r[f] = o[f];
    return r;
  });

  const selected = routeOptions.find((r) => routeKey(r) === input.selectedKey) || null;

  return {
    fields: {
      title: String(input.title || "").trim().slice(0, 200),
      vessel: input.vessel,
      origin: input.origin,
      destination: input.destination,
      departureDate: toDate(input.departureDate),
      deadline: toDate(input.deadline),
      cargo: {
        type: input.cargo?.type || null,
        quantityTons: Number(input.cargo?.quantityTons) > 0 ? Number(input.cargo.quantityTons) : null,
      },
      fuelPriceUsdPerTon: Number(input.fuelPriceUsdPerTon) > 0 ? Number(input.fuelPriceUsdPerTon) : 600,
      priority: ["Time", "Cost", "Safety", "Balanced"].includes(input.priority) ? input.priority : "Balanced",
      routeOptions,
      selectedRouteId: selected?._id || null,
      decision: sanitizeDecision(input.decision, selected, routeOptions),
    },
    warnings: cost.warnings,
  };
}

/** Rebuild what the editor page needs from a saved voyage (no API calls) */
export function toEditorPayload(v, names = {}) {
  const options = (v.routeOptions || []).map((o, i) => {
    const b = breakdown(o.inputsUsed || {});
    const destWait = o.inputsUsed?.portWaitHours?.destination || 0;
    const berthEta = o.berthEta || new Date(new Date(o.eta).getTime() + destWait * HOUR_MS);
    const gap = deadlineGap(berthEta, v.deadline ? new Date(new Date(v.deadline).getTime() + 86399000) : null);
    return {
      ...o,
      _id: String(o._id),
      id: `route-${i + 1}`,
      berthEta,
      breakdown: b,
      deadlineGapDays: gap ? gap.days : null,
      costPerTonUsd: costPerTon(o.totalCostUsd, v.cargo?.quantityTons),
      totalDaysToBerth: Math.round((((o.durationHours || 0) + destWait) / 24) * 10) / 10,
      nogo: (o.pointsToWatch || []).filter((p) => p.status === "nogo").length,
      timeline: [
        { kind: "depart", label: "Depart", place: names[v.origin] || v.origin, time: v.departureDate },
        { kind: "arrive", label: "Arrive off port", place: names[v.destination] || v.destination, time: o.eta },
        { kind: "berth", label: "At berth", place: names[v.destination] || v.destination, time: berthEta, note: destWait ? `~${destWait} h port wait` : "" },
      ],
    };
  });

  if (options.length) {
    const cheapest = options.reduce((a, b) => (b.totalCostUsd < a.totalCostUsd ? b : a));
    const quickest = options.reduce((a, b) => (new Date(b.berthEta) < new Date(a.berthEta) ? b : a));
    options.forEach((o) => {
      o.vsCheapestUsd = o.totalCostUsd - cheapest.totalCostUsd;
      o.isCheapest = o === cheapest;
      o.isQuickest = o === quickest;
    });
  }

  const selected = options.find((o) => o._id === String(v.selectedRouteId)) || null;
  const first = options[0]?.inputsUsed || {};
  const oldest = options.length ? Math.min(...options.map((o) => new Date(o.computedAt || 0).getTime())) : Date.now();

  return {
    form: {
      title: v.title || "",
      vessel: String(v.vessel?._id || v.vessel || ""),
      origin: v.origin,
      destination: v.destination,
      departureDate: ymd(v.departureDate),
      deadline: ymd(v.deadline),
      cargoType: v.cargo?.type || "",
      quantityTons: v.cargo?.quantityTons ?? "",
      priority: v.priority || "Balanced",
      fuelPriceUsdPerTon: v.fuelPriceUsdPerTon ?? 600,
    },
    cost: {
      generatedAt: options[0]?.computedAt || v.updatedAt,
      setup: {
        origin: v.origin,
        destination: v.destination,
        originName: names[v.origin] || v.origin,
        destinationName: names[v.destination] || v.destination,
        departure: v.departureDate,
        deadline: ymd(v.deadline) || null,
        priority: v.priority,
        cargo: v.cargo,
        vessel: {
          _id: v.vessel?._id,
          name: v.vessel?.name || "Vessel",
          type: v.vessel?.type,
          speedKnots: first.speedKnots,
          fuelPerDayTons: first.fuelPerDayTons,
          dailyCostUsd: first.dailyCostUsd,
        },
        fuelPriceUsdPerTon: first.fuelPriceUsdPerTon,
      },
      options,
      warnings: ["Loaded from a saved draft. Canal timings appear after you recalculate."],
    },
    selectedKey: selected ? routeKey(selected) : null,
    decision: normalizeDecision(v.decision, selected, options),
    dataAgeHours: Math.round((Date.now() - oldest) / 3600000),
  };
}