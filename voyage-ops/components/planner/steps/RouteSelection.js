"use client";
import { TbBolt, TbShieldCheck, TbCurrencyDollar, TbStarFilled, TbCircleCheck, TbCircleX, TbArrowUpRight, TbArrowDownRight, TbMinus } from "react-icons/tb";
import DecisionForm from "./DecisionFrom";
import { compareRoutes, routeKey, routeName, usd, daysToBerth } from "@/lib/pipeline/tradeoffs";

const cn = (...c) => c.filter(Boolean).join(" ");
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—");

const ROUTE_STYLE = {
  Fastest: { chip: "bg-sea-100 text-sea-700", Icon: TbBolt },
  Safest: { chip: "bg-success-soft text-success", Icon: TbShieldCheck },
  Cheapest: { chip: "bg-warning-soft text-warning-strong", Icon: TbCurrencyDollar },
};

function Chips({ labels = [] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((l) => {
        const s = ROUTE_STYLE[l];
        if (!s) return null;
        return (
          <span key={l} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none", s.chip)}>
            <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {l}
          </span>
        );
      })}
    </div>
  );
}

export default function RouteSelection({ costResult, selectedKey, onSelect, decision, onDecisionChange, onSuggest, readiness, disabled = false }) {
  const options = costResult?.options || [];
  const selected = options.find((o) => routeKey(o) === selectedKey) || null;
  const others = options.filter((o) => routeKey(o) !== selectedKey);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        {/* A. Choose */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-lg font-semibold text-slate-900">Choose a route</h3>
            <p className="mt-0.5 text-sm text-slate-500">The recommended route is selected for you. You can pick another.</p>
          </div>
          <div role="radiogroup" className="flex flex-col gap-3 p-6">
            {options.map((o) => {
              const active = routeKey(o) === selectedKey;
              return (
                <button
                  key={routeKey(o)}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => !disabled && onSelect(routeKey(o))}
                  disabled={disabled}
                  className={cn(
                    "flex w-full cursor-pointer flex-wrap items-center gap-4 rounded-md border p-4 text-left transition disabled:cursor-not-allowed",
                    active ? "border-sea-500 bg-sea-50 ring-4 ring-sea-500/10" : "border-slate-200 hover:border-sea-200 hover:bg-sea-50"
                  )}
                >
                  <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", active ? "border-sea-500" : "border-slate-300")}>
                    {active && <span className="h-2.5 w-2.5 rounded-full bg-sea-500" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chips labels={o.labels} />
                      {o.recommended && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sea-500 px-2.5 py-1 text-xs font-semibold leading-none text-white">
                          <TbStarFilled className="h-3 w-3" aria-hidden="true" />
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">
                      <span className="font-semibold text-slate-900">{usd(o.totalCostUsd)}</span> · {daysToBerth(o)} days · at berth {fmtDay(o.berthEta)}
                      {o.canalsUsed?.length ? ` · via ${o.canalsUsed.join(", ")}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {o.flags?.avoid > 0 && <span className="rounded-full bg-risk-high-soft px-2.5 py-1 text-xs font-semibold leading-none text-risk-high">{o.flags.avoid} Avoid</span>}
                    {o.flags?.caution > 0 && (
                      <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold leading-none text-warning-strong">{o.flags.caution} Caution</span>
                    )}
                    {o.meetsDeadline === false && <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold leading-none text-danger">Late</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* B. Trade-offs */}
        {selected && others.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-semibold text-slate-900">Trade-offs of your choice</h3>
              <p className="mt-0.5 text-sm text-slate-500">{routeName(selected)} compared with each other route.</p>
            </div>
            <div className="flex flex-col divide-y divide-slate-100">
              {others.map((o) => (
                <div key={routeKey(o)} className="px-6 py-4">
                  <p className="text-sm font-medium text-slate-700">vs {routeName(o)}</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {compareRoutes(selected, o).map((i) => (
                      <li
                        key={i.text}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none",
                          i.better === true ? "bg-success-soft text-success" : i.better === false ? "bg-danger-soft text-danger" : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {i.better === true ? (
                          <TbArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : i.better === false ? (
                          <TbArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <TbMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {i.text}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* C. Decision */}
        {selected && (
          <DecisionForm decision={decision} onChange={onDecisionChange} selected={selected} options={options} onSuggest={onSuggest} disabled={disabled} />
        )}
      </div>

      {/* D. Readiness */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-slate-900">Ready to submit?</h3>
            {readiness?.ready ? (
              <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold leading-none text-success">Ready</span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold leading-none text-slate-600">Not yet</span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">You can save a draft at any time. Everything here is needed only for Submit.</p>
          <ul className="mt-4 flex flex-col gap-2">
            {(readiness?.items || []).map((i) => (
              <li key={i.key} className={cn("flex items-start gap-2 text-sm", i.ok ? "text-slate-700" : "text-slate-500")}>
                {i.ok ? (
                  <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <TbCircleX className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                {i.label}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}