"use client";
import Link from "next/link";
import {
  TbCircleCheck,
  TbCircleX,
  TbArrowLeft,
  TbBolt,
  TbShieldCheck,
  TbCurrencyDollar,
  TbSend,
  TbLeaf,
  TbAlertTriangle,
} from "react-icons/tb";
import { REASON_OPTIONS, MITIGATION_OPTIONS, routeName, usd, daysToBerth } from "@/lib/pipeline/tradeoffs";

const cn = (...c) => c.filter(Boolean).join(" ");
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
const labelOf = (list, v) => list.find((o) => o.value === v)?.label || v;
const PRIORITY = { Time: "Fastest", Cost: "Cheapest", Safety: "Safest", Balanced: "Balanced" };

const ROUTE_STYLE = {
  Fastest: { chip: "bg-sea-100 text-sea-700", Icon: TbBolt },
  Safest: { chip: "bg-success-soft text-success", Icon: TbShieldCheck },
  Cheapest: { chip: "bg-warning-soft text-warning-strong", Icon: TbCurrencyDollar },
};
const STATUS_BADGE = {
  nogo: ["bg-danger-soft text-danger", "No-go"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
};

function Section({ title, children, action }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        {action}
      </div>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

function Row({ label, value }) {
  return (
    <div className="grid grid-cols-3 gap-4 py-1.5">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="col-span-2 text-sm font-medium text-slate-900">{value || "—"}</dd>
    </div>
  );
}

export default function SubmitReview({ costResult, selected, decision, readiness, confirmed, onConfirm, onBackToSelect, submittedVoyage, disabled }) {
  const setup = costResult?.setup || {};
  const d = decision;

  /* ---------- After submit ---------- */
  if (submittedVoyage) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-success-soft text-success">
          <TbSend className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-2xl font-bold text-sea-900">Submitted for approval</h2>
        <p className="mt-1 text-base text-slate-500">
          {submittedVoyage.voyageNo} is now with the Admin. You'll get an alert when it's approved or rejected.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/planner/voyages" className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
            Go to My Voyages
          </Link>
          <Link href="/planner" className="inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="mx-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-sm text-slate-500">Select a route first.</p>
        <button type="button" onClick={onBackToSelect} className="mt-4 cursor-pointer text-sm font-semibold text-sea-600 hover:underline">
          Back to Select
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        {/* Voyage details */}
        <Section title="Voyage details">
          <dl>
            <Row label="Vessel" value={`${setup.vessel?.name || ""}${setup.vessel?.type ? ` · ${setup.vessel.type}` : ""}`} />
            <Row label="Route" value={`${setup.originName} → ${setup.destinationName}`} />
            <Row label="Departure" value={fmtDay(setup.departure)} />
            <Row label="Deadline" value={setup.deadline ? fmtDay(setup.deadline) : "None"} />
            <Row
              label="Cargo"
              value={
                setup.cargo?.type || setup.cargo?.quantityTons
                  ? `${setup.cargo?.type || "Cargo"}${setup.cargo?.quantityTons ? ` · ${Number(setup.cargo.quantityTons).toLocaleString("en-US")} t` : ""}`
                  : ""
              }
            />
            <Row label="Priority" value={PRIORITY[setup.priority] || setup.priority} />
          </dl>
        </Section>

        {/* Chosen route */}
        <Section title="Chosen route">
          <div className="flex flex-wrap gap-1.5">
            {selected.labels.map((l) => {
              const s = ROUTE_STYLE[l];
              return (
                <span key={l} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none", s?.chip)}>
                  {s && <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                  {l}
                </span>
              );
            })}
            {selected.recommended && <span className="rounded-full bg-sea-500 px-2.5 py-1 text-xs font-semibold leading-none text-white">Recommended</span>}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["Total cost", usd(selected.totalCostUsd)],
              ["Days to berth", `${daysToBerth(selected)} days`],
              ["At berth", fmtDay(selected.berthEta)],
              ["CO₂", `${Math.round(selected.co2Tons || 0).toLocaleString("en-US")} t`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-md bg-sea-50 px-3 py-2">
                <p className="text-xs text-slate-500">{k}</p>
                <p className="text-sm font-semibold text-sea-900">{v}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {selected.distanceNm?.toLocaleString("en-US")} nm
            {selected.canalsUsed?.length ? ` · via ${selected.canalsUsed.join(", ")}` : " · no canals"}
            {selected.zonesCrossed?.length ? ` · crosses ${selected.zonesCrossed.join(", ")}` : ""}
          </p>
          {selected.meetsDeadline === false && (
            <p className="mt-2 flex items-center gap-2 text-sm text-danger">
              <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />
              Reaches the berth after the deadline.
            </p>
          )}
        </Section>

        {/* Decision */}
        <Section
          title="Your decision"
          action={
            <button type="button" onClick={onBackToSelect} className="cursor-pointer text-sm font-semibold text-sea-600 hover:underline">
              Edit
            </button>
          }
        >
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Summary</p>
              <p className="mt-1 text-sm text-slate-900">{d.summary || "—"}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Why this route</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {d.reasons.length ? (
                  d.reasons.map((r) => (
                    <span key={r} className="rounded-full bg-sea-100 px-2.5 py-1 text-xs font-semibold leading-none text-sea-700">
                      {labelOf(REASON_OPTIONS, r)}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">—</span>
                )}
              </div>
              {d.details && <p className="mt-2 text-sm text-slate-700">{d.details}</p>}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risks accepted</p>
              {d.risksAccepted.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">No flagged points on this route.</p>
              ) : (
                <ul className="mt-1.5 flex flex-col gap-2">
                  {d.risksAccepted.map((r) => {
                    const [cls, label] = STATUS_BADGE[r.status] || STATUS_BADGE.caution;
                    return (
                      <li key={r.ref} className="rounded-md border border-slate-200 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{label}</span>
                          <span className="text-sm font-medium text-slate-900">{r.name}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {r.mitigations.length ? r.mitigations.map((m) => labelOf(MITIGATION_OPTIONS, m)).join(", ") : <span className="text-slate-400">No mitigation</span>}
                          {r.note ? ` · ${r.note}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {d.alternativesRejected.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Routes not chosen</p>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {d.alternativesRejected.map((a) => (
                    <li key={a.routeKey} className="text-sm text-slate-700">
                      <span className="font-medium text-slate-900">{routeName(a)}:</span> {a.reason || <span className="text-slate-400">no reason given</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selected.meetsDeadline === false && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Deadline impact</p>
                <p className="mt-1 text-sm text-slate-700">
                  Customer informed: <span className="font-medium">{d.deadline.customerInformed || "—"}</span>
                  {d.deadline.note ? ` · ${d.deadline.note}` : ""}
                </p>
              </div>
            )}

            {d.assumptions && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assumptions and notes</p>
                <p className="mt-1 text-sm text-slate-700">{d.assumptions}</p>
              </div>
            )}
          </div>
        </Section>
      </div>

      {/* Checklist + confirm */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-900">Before you submit</h3>
          <ul className="mt-4 flex flex-col gap-2">
            {readiness.items.map((i) => (
              <li key={i.key} className={cn("flex items-start gap-2 text-sm", i.ok ? "text-slate-700" : "text-danger")}>
                {i.ok ? (
                  <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <TbCircleX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                {i.label}
              </li>
            ))}
          </ul>

          {!readiness.ready ? (
            <button
              type="button"
              onClick={onBackToSelect}
              className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50"
            >
              <TbArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Select to finish
            </button>
          ) : (
            <label className="mt-5 flex cursor-pointer items-start gap-2 rounded-md bg-sea-50 p-3 text-sm text-sea-900">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => onConfirm(e.target.checked)}
                disabled={disabled}
                className="mt-0.5 h-4 w-4 cursor-pointer accent-sea-500"
              />
              I confirm the voyage details, chosen route and decision are correct and ready for Admin review.
            </label>
          )}

          <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
            <TbLeaf className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            After submitting, the voyage is locked until the Admin approves or rejects it.
          </p>
        </div>
      </aside>
    </div>
  );
}