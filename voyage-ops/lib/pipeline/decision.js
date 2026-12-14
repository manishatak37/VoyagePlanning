// Server-side cleaning: keep only valid values, trim text, cap lengths.
import { normalizeDecision, REASON_OPTIONS, MITIGATION_OPTIONS, CUSTOMER_INFORMED } from "./tradeoffs";

const REASONS = new Set(REASON_OPTIONS.map((o) => o.value));
const MITIGATIONS = new Set(MITIGATION_OPTIONS.map((o) => o.value));
const txt = (v, max) => String(v || "").trim().slice(0, max);

export function sanitizeDecision(raw, selected, options) {
  const d = normalizeDecision(raw, selected, options);
  return {
    summary: txt(d.summary, 500),
    reasons: [...new Set(d.reasons)].filter((r) => REASONS.has(r)),
    details: txt(d.details, 2000),
    risksAccepted: d.risksAccepted.map((r) => ({
      ref: txt(r.ref, 100),
      name: txt(r.name, 200),
      status: r.status,
      mitigations: [...new Set(r.mitigations || [])].filter((m) => MITIGATIONS.has(m)),
      note: txt(r.note, 500),
    })),
    alternativesRejected: d.alternativesRejected.map((a) => ({
      routeKey: txt(a.routeKey, 2000),
      labels: a.labels,
      reason: txt(a.reason, 1000),
    })),
    deadline: {
      customerInformed: CUSTOMER_INFORMED.includes(d.deadline.customerInformed) ? d.deadline.customerInformed : "",
      note: txt(d.deadline.note, 500),
    },
    assumptions: txt(d.assumptions, 1000),
    updatedAt: new Date(),
  };
}