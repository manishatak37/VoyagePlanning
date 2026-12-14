// Pure helpers (no database): used by the page AND the server.
// Route comparison, suggested decision text, and the "ready to submit" checklist.

export const REASON_OPTIONS = [
  { value: "Safety", label: "Safety / risk avoidance" },
  { value: "Cost", label: "Lower cost" },
  { value: "Time", label: "Time / deadline" },
  { value: "Customer", label: "Customer / charterer requirement" },
  { value: "Emissions", label: "Lower emissions" },
  { value: "CanalRestriction", label: "Canal not available / restricted" },
  { value: "Other", label: "Other" },
];

export const MITIGATION_OPTIONS = [
  { value: "WeatherRouting", label: "Weather routing" },
  { value: "ReduceSpeed", label: "Reduce speed" },
  { value: "Delay", label: "Delay departure" },
  { value: "ArmedGuards", label: "Armed guards" },
  { value: "BMPMeasures", label: "BMP security measures" },
  { value: "Convoy", label: "Convoy / escort" },
  { value: "Other", label: "Other" },
];

export const CUSTOMER_INFORMED = ["Yes", "No", "NA"];

export const EMPTY_DECISION = {
  summary: "",
  reasons: [],
  details: "",
  risksAccepted: [],
  alternativesRejected: [],
  deadline: { customerInformed: "", note: "" },
  assumptions: "",
};

export const MIN_SUMMARY = 20;

export const routeKey = (o) => (o?.path || []).join(">");
export const routeName = (o) => (o?.labels?.length ? o.labels.join(" & ") : "Route");

const DAY_MS = 24 * 3600 * 1000;
const one = (v) => Math.round(v * 10) / 10;
export const usd = (v) => {
  const a = Math.abs(v || 0);
  const s = a >= 1e6 ? `$${(a / 1e6).toFixed(2)}M` : a >= 1000 ? `$${Math.round(a / 1000).toLocaleString("en-US")}K` : `$${Math.round(a)}`;
  return v < 0 ? `−${s}` : s;
};

/** Days from departure to berth, works for fresh and saved routes */
export const daysToBerth = (o) =>
  o.totalDaysToBerth ?? one(((o.durationHours || 0) + (o.inputsUsed?.portWaitHours?.destination || 0)) / 24);

/** Keep risks/alternatives in sync with the selected route, keeping what was already typed */
export function normalizeDecision(decision, selected, options = []) {
  const d = {
    ...EMPTY_DECISION,
    ...(decision || {}),
    deadline: { ...EMPTY_DECISION.deadline, ...(decision?.deadline || {}) },
    reasons: [...(decision?.reasons || [])],
  };
  if (!selected) return d;

  const prevRisks = new Map((d.risksAccepted || []).map((r) => [r.ref, r]));
  d.risksAccepted = (selected.pointsToWatch || []).map((p) => ({
    ref: p.ref,
    name: p.name,
    status: p.status,
    mitigations: prevRisks.get(p.ref)?.mitigations || [],
    note: prevRisks.get(p.ref)?.note || "",
  }));

  const selKey = routeKey(selected);
  const prevAlt = new Map((d.alternativesRejected || []).map((a) => [a.routeKey, a]));
  d.alternativesRejected = options
    .filter((o) => routeKey(o) !== selKey)
    .map((o) => ({ routeKey: routeKey(o), labels: o.labels || [], reason: prevAlt.get(routeKey(o))?.reason || "" }));

  return d;
}

/** How route A compares with route B, from A's point of view */
export function compareRoutes(a, b) {
  const items = [];
  const days = (new Date(a.berthEta).getTime() - new Date(b.berthEta).getTime()) / DAY_MS;
  const cost = (a.totalCostUsd || 0) - (b.totalCostUsd || 0);
  const avoid = (a.flags?.avoid || 0) - (b.flags?.avoid || 0);
  const caution = (a.flags?.caution || 0) - (b.flags?.caution || 0);
  const co2 = (a.co2Tons || 0) - (b.co2Tons || 0);

  if (Math.abs(days) >= 0.1) items.push({ text: `${one(Math.abs(days))} days ${days > 0 ? "slower" : "faster"}`, better: days < 0 });
  if (Math.abs(cost) >= 1000) items.push({ text: `${usd(Math.abs(cost))} ${cost > 0 ? "more expensive" : "cheaper"}`, better: cost < 0 });
  if (avoid) items.push({ text: `${Math.abs(avoid)} ${avoid > 0 ? "more" : "fewer"} Avoid (piracy) points`, better: avoid < 0 });
  if (caution) items.push({ text: `${Math.abs(caution)} ${caution > 0 ? "more" : "fewer"} Caution points`, better: caution < 0 });
  if (Math.abs(co2) >= 1) items.push({ text: `${Math.round(Math.abs(co2)).toLocaleString("en-US")} t ${co2 > 0 ? "more" : "less"} CO₂`, better: co2 < 0 });
  if (!items.length) items.push({ text: "Same time, cost and risk", better: null });
  return items;
}

/** Fill EMPTY fields with suggestions from the numbers (never overwrites typed text) */
export function suggestDecision(decision, selected, options = [], setup = {}) {
  const d = normalizeDecision(decision, selected, options);
  if (!selected) return d;
  const others = options.filter((o) => routeKey(o) !== routeKey(selected));
  const name = routeName(selected);
  const canals = selected.canalsUsed?.length ? ` via ${selected.canalsUsed.join(", ")}` : "";
  const avoid = selected.flags?.avoid || 0;

  if (!d.summary.trim()) {
    d.summary = `${name} route chosen${canals}: ${daysToBerth(selected)} days to berth, total cost ${usd(selected.totalCostUsd)}${
      avoid ? `, passing ${avoid} Avoid points with mitigation in place` : ", avoiding all piracy zones"
    }.`;
  }

  if (!d.reasons.length) {
    const map = { Fastest: "Time", Cheapest: "Cost", Safest: "Safety" };
    d.reasons = [...new Set((selected.labels || []).map((l) => map[l]).filter(Boolean))];
  }

  if (!d.details.trim() && others.length) {
    d.details = others
      .map((o) => `Compared with ${routeName(o)}: ${compareRoutes(selected, o).map((i) => i.text).join(", ")}.`)
      .join(" ");
  }

  d.risksAccepted = d.risksAccepted.map((r) => {
    if (r.mitigations.length) return r;
    const p = (selected.pointsToWatch || []).find((x) => x.ref === r.ref);
    const text = (p?.reasons || []).join(" ").toLowerCase();
    const mitigations = [];
    if (text.includes("piracy") || text.includes("conflict")) mitigations.push("BMPMeasures");
    if (text.includes("wave") || text.includes("wind") || text.includes("weather")) mitigations.push("WeatherRouting");
    return { ...r, mitigations: mitigations.length ? mitigations : r.mitigations };
  });

  d.alternativesRejected = d.alternativesRejected.map((a) => {
    if (a.reason.trim()) return a;
    const alt = others.find((o) => routeKey(o) === a.routeKey);
    if (!alt) return a;
    return { ...a, reason: `Not chosen: ${compareRoutes(alt, selected).map((i) => i.text).join(", ")}.` };
  });

  if (!d.assumptions.trim()) {
    const inp = selected.inputsUsed || {};
    d.assumptions = `Fuel at $${inp.fuelPriceUsdPerTon ?? setup.fuelPriceUsdPerTon ?? "—"}/t, vessel cost ${usd(
      inp.dailyCostUsd || 0
    )}/day. Canal tolls and port costs are estimates.`;
  }

  return d;
}

/** What's still missing before Submit (used by the page checklist AND the Submit API) */
export function readiness(decision, selected, options = []) {
  const d = normalizeDecision(decision, selected, options);
  const items = [];
  items.push({ key: "route", label: "Route selected", ok: !!selected });
  if (!selected) return { ready: false, items };

  const nogo = (selected.pointsToWatch || []).filter((p) => p.status === "nogo").length;
  items.push({ key: "nogo", label: nogo ? `${nogo} No-go point(s) on this route: regenerate routes` : "No No-go points on the route", ok: nogo === 0 });

  items.push({ key: "summary", label: `Decision summary (at least ${MIN_SUMMARY} characters)`, ok: d.summary.trim().length >= MIN_SUMMARY });
  items.push({ key: "reasons", label: "At least one reason for choosing this route", ok: d.reasons.length > 0 });

  const avoidRisks = d.risksAccepted.filter((r) => r.status === "avoid");
  const missingMit = avoidRisks.filter((r) => !r.mitigations.length).length;
  if (avoidRisks.length) {
    items.push({
      key: "mitigation",
      label: missingMit ? `Mitigation for every Avoid point (${missingMit} missing)` : "Mitigation for every Avoid point",
      ok: missingMit === 0,
    });
  }

  if (d.alternativesRejected.length) {
    const missingAlt = d.alternativesRejected.filter((a) => a.reason.trim().length < 5).length;
    items.push({
      key: "alternatives",
      label: missingAlt ? `Reason for each route not chosen (${missingAlt} missing)` : "Reason for each route not chosen",
      ok: missingAlt === 0,
    });
  }

  if (selected.meetsDeadline === false) {
    items.push({ key: "deadline", label: "Route is late: say whether the customer was informed", ok: CUSTOMER_INFORMED.includes(d.deadline.customerInformed) });
  }

  return { ready: items.every((i) => i.ok), items };
}