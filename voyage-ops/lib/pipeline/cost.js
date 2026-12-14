// STEP 5: Cost & ETA for the EXACT routes shown in step 4.
// Re-checks every path on the server (never trusts numbers from the browser).
import { loadStageContext, PipelineError } from "./context";
import { vesselLimits, STATUS_RANK } from "./rules";
import { buildEdgeLookup, evaluatePath, summarizeRoute } from "./routing";
import { breakdown, deadlineGap, costPerTon } from "./costing";
import { ROUTE_LABELS } from "@/models/Voyage";

const HOUR_MS = 3600 * 1000;

export async function runCost(input) {
  const ctx = await loadStageContext(input);
  const { now, vessel, edges, byCode, origin, destination, departure } = ctx;
  const warnings = [...ctx.warnings];

  const routes = input.routes;
  if (!Array.isArray(routes) || routes.length === 0) throw new PipelineError("Generate routes first (step 4).", 409);
  if (routes.length > 3) throw new PipelineError("Too many routes sent. Regenerate routes.", 400);

  const limits = vesselLimits(vessel);
  const edgeLookup = buildEdgeLookup(edges);
  const deadline = input.deadline ? new Date(`${input.deadline}T23:59:59Z`) : null;
  const quantityTons = Number(input.cargo?.quantityTons) || null;
  const destWait = byCode.get(destination)?.port?.avgWaitHours || 0;

  const options = routes.map((r, i) => {
    const labels = (Array.isArray(r.labels) ? r.labels : []).filter((l) => ROUTE_LABELS.includes(l));
    const name = labels.join(" & ") || `Route ${i + 1}`;

    const ev = evaluatePath({ path: r.path, ctx, limits, edgeLookup });
    if (!ev.ok) throw new PipelineError(`The ${name} route is no longer valid: ${ev.error}. Regenerate routes.`, 409);

    const s = summarizeRoute(ev.found, ctx);
    const b = breakdown(s.inputsUsed);
    const berthEta = new Date(s.eta.getTime() + destWait * HOUR_MS);
    const gap = deadlineGap(berthEta, deadline);

    if (s.flags.nogo > 0) warnings.push(`The ${name} route now passes a No-go point. Regenerate routes before saving.`);

    // ETA timeline
    const timeline = [
      { kind: "depart", label: "Depart", place: byCode.get(origin).name, time: departure },
      ...s.canalEvents.map((c) => ({ kind: "canal", label: c.name, place: c.name, time: c.time, note: c.waitHours ? `~${c.waitHours} h queue` : "" })),
      { kind: "arrive", label: "Arrive off port", place: byCode.get(destination).name, time: s.eta },
      { kind: "berth", label: "At berth", place: byCode.get(destination).name, time: berthEta, note: destWait ? `~${destWait} h port wait` : "" },
    ];

    return {
      // ----- Stored on Save draft (matches the Voyage RouteOption schema) -----
      labels,
      recommended: !!r.recommended,
      fallback: !!r.fallback,
      path: s.path,
      distanceNm: s.distanceNm,
      durationHours: s.totalHours,
      eta: s.eta,
      berthEta,
      totalCostUsd: b.totalUsd,
      co2Tons: b.co2Tons,
      canalsUsed: s.canalsUsed,
      zonesCrossed: s.zonesCrossed,
      flags: { avoid: s.flags.avoid, caution: s.flags.caution, clear: s.flags.clear },
      meetsDeadline: gap ? gap.onTime : null,
      pointsToWatch: s.pointsToWatch
        .sort((x, y) => STATUS_RANK[y.status] - STATUS_RANK[x.status])
        .map((p) => ({ kind: p.kind, ref: p.id, name: p.name, status: p.status, eta: p.eta, reasons: p.reasons, weather: p.weather })),
      inputsUsed: s.inputsUsed,
      computedAt: now,

      // ----- Screen only (NOT stored: rebuilt from inputsUsed when needed) -----
      id: `route-${i + 1}`,
      breakdown: b,
      deadlineGapDays: gap ? gap.days : null,
      costPerTonUsd: costPerTon(b.totalUsd, quantityTons),
      totalDaysToBerth: Math.round(((s.totalHours + destWait) / 24) * 10) / 10,
      timeline,
      nogo: s.flags.nogo,
    };
  });

  // Ranking
  const cheapest = options.reduce((a, b) => (b.totalCostUsd < a.totalCostUsd ? b : a));
  const quickest = options.reduce((a, b) => (b.berthEta < a.berthEta ? b : a));
  options.forEach((o) => {
    o.vsCheapestUsd = o.totalCostUsd - cheapest.totalCostUsd;
    o.isCheapest = o === cheapest;
    o.isQuickest = o === quickest;
  });

  const labelledCheapest = options.find((o) => o.labels.includes("Cheapest"));
  if (labelledCheapest && labelledCheapest !== cheapest) {
    warnings.push("With port costs and waiting included, a different route is now the cheapest overall.");
  }

  const late = options.filter((o) => o.meetsDeadline === false);
  if (late.length) warnings.push(`${late.map((o) => o.labels.join(" & ")).join(", ")} would reach the berth after your deadline.`);

  if (!options.some((o) => o.recommended)) options[0].recommended = true;
  options.sort((a, b) => (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0));

  return {
    generatedAt: now,
    setup: {
      origin,
      destination,
      originName: byCode.get(origin).name,
      destinationName: byCode.get(destination).name,
      departure,
      deadline: input.deadline || null,
      priority: input.priority || "Balanced",
      cargo: input.cargo || null,
      vessel: {
        _id: vessel._id,
        name: vessel.name,
        type: vessel.type,
        speedKnots: vessel.speedKnots,
        fuelPerDayTons: vessel.fuelPerDayTons,
        dailyCostUsd: options[0].inputsUsed.dailyCostUsd,
      },
      fuelPriceUsdPerTon: options[0].inputsUsed.fuelPriceUsdPerTon,
    },
    options,
    cheapestId: cheapest.id,
    quickestId: quickest.id,
    warnings,
  };
}