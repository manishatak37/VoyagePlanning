import { runIngest } from "@/lib/pipeline/ingest";
import { runRisk } from "@/lib/pipeline/risk";
import { runRoutes } from "@/lib/pipeline/routes";
import { runCost } from "@/lib/pipeline/cost";
import { trimOption } from "@/lib/replan";
import { loadNodeMap } from "@/lib/activeRoute";

const addDays = (ymd, n) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const isPipelineError = (e) => e?.name === "PipelineError"; // ingest and context each have their own class

/* ingest → risk → routes → cost, in one go */
async function runChain(input) {
  await runIngest(input);
  await runRisk(input);
  const r = await runRoutes(input);
  const routes = (r.options || []).map((o) => ({ labels: o.labels, path: o.path, recommended: o.recommended, fallback: o.fallback }));
  if (!routes.length) return { options: [], warnings: r.warnings || [], blocked: "No route found." };
  const c = await runCost({ ...input, routes });
  return { options: (c.options || []).map(trimOption), warnings: c.warnings || [] };
}

async function safeChain(input) {
  try {
    return await runChain(input);
  } catch (e) {
    if (isPipelineError(e)) return { options: [], warnings: [], blocked: e.message };
    throw e;
  }
}

const pick = (res) => res.options.find((o) => o.recommended) || res.options[0] || null;

/* Run "today" and "what-if", then compare */
export async function runSimulation(base, scenario) {
  const today = { ...base, simulate: true };
  const whatIfInput = {
    ...base,
    simulate: true,
    scenario,
    departureDate: addDays(base.departureDate, scenario.delayDays || 0),
    fuelPriceUsdPerTon: Math.round(base.fuelPriceUsdPerTon * (1 + (scenario.fuelPct || 0) / 100)),
  };

  const baseline = await safeChain(today);
  const whatIf = await safeChain(whatIfInput);

  // Coordinates for the map
  const nodes = await loadNodeMap([...baseline.options, ...whatIf.options].flatMap((o) => o.path));
  const coordsOf = (o) => (o ? o.path.map((p) => nodes[p]).filter(Boolean).map((n) => [n.lat, n.lng]) : []);
  const withMap = (res) => ({ ...res, recommended: pick(res), coords: coordsOf(pick(res)) });

  const b = pick(baseline);
  const w = pick(whatIf);
  const diff =
    b && w
      ? {
          days: ((w.durationHours || 0) - (b.durationHours || 0)) / 24,
          costUsd: (w.totalCostUsd || 0) - (b.totalCostUsd || 0),
          co2Tons: (w.co2Tons || 0) - (b.co2Tons || 0),
          arrivalDays: (new Date(w.berthEta) - new Date(b.berthEta)) / 86400000,
        }
      : null;

  return {
    baseline: withMap(baseline),
    whatIf: withMap(whatIf),
    diff,
    inputs: {
      today: { departureDate: today.departureDate, fuelPrice: today.fuelPriceUsdPerTon },
      whatIf: { departureDate: whatIfInput.departureDate, fuelPrice: whatIfInput.fuelPriceUsdPerTon },
    },
  };
}