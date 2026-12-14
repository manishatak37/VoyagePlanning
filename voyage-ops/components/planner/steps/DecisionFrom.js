"use client";
import { TbSparkles, TbAlertTriangle } from "react-icons/tb";
import {
  REASON_OPTIONS,
  MITIGATION_OPTIONS,
  MIN_SUMMARY,
  compareRoutes,
  routeKey,
  routeName,
  usd,
  daysToBerth,
} from "@/lib/pipeline/tradeoffs";

const cn = (...c) => c.filter(Boolean).join(" ");
const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const fmtUTC = (d) =>
  d
    ? `${new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}, ${new Date(d).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      })} UTC`
    : "";

const STATUS_BADGE = {
  nogo: ["bg-danger-soft text-danger", "No-go"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
};

const inputCls =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sea-500 focus:outline-none focus:ring-4 focus:ring-sea-500/20 disabled:bg-slate-100 disabled:text-slate-500";

function Pill({ active, onClick, children, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
        active ? "border-sea-500 bg-sea-500 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-sea-300 hover:bg-sea-50"
      )}
    >
      {children}
    </button>
  );
}

function Block({ n, title, hint, required, children }) {
  return (
    <div className="border-t border-slate-200 px-6 py-5 first:border-t-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">
          <span className="mr-2 text-sea-600">{n}</span>
          {title}
          {required && <span className="ml-1.5 text-xs font-medium text-slate-400">(needed to submit)</span>}
        </h4>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export default function DecisionForm({ decision, onChange, selected, options = [], onSuggest, disabled = false }) {
  const d = decision;
  const set = (patch) => onChange({ ...d, ...patch });
  const others = options.filter((o) => routeKey(o) !== routeKey(selected));
  const late = selected?.meetsDeadline === false;

  const setRisk = (ref, patch) => set({ risksAccepted: d.risksAccepted.map((r) => (r.ref === ref ? { ...r, ...patch } : r)) });
  const setAlt = (key, reason) => set({ alternativesRejected: d.alternativesRejected.map((a) => (a.routeKey === key ? { ...a, reason } : a)) });

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Your decision</h3>
          <p className="mt-0.5 text-sm text-slate-500">The Admin reads this, and it becomes part of the voyage report.</p>
        </div>
        <button
          type="button"
          onClick={onSuggest}
          disabled={disabled || !selected}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-sea-200 bg-white px-3 py-2 text-sm font-semibold text-sea-700 transition-colors hover:bg-sea-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <TbSparkles className="h-4 w-4" aria-hidden="true" />
          Fill suggestions
        </button>
      </div>

      {/* 1 Summary */}
      <Block n="1" title="Decision summary" required hint={`${d.summary.length} / 500`}>
        <textarea
          rows={2}
          maxLength={500}
          value={d.summary}
          onChange={(e) => set({ summary: e.target.value })}
          disabled={disabled}
          placeholder="Safest route via the Cape chosen to avoid the Gulf of Aden piracy zone."
          className={inputCls}
        />
        {d.summary.trim().length > 0 && d.summary.trim().length < MIN_SUMMARY && (
          <p className="mt-1 text-xs text-warning-strong">At least {MIN_SUMMARY} characters needed to submit.</p>
        )}
      </Block>

      {/* 2 Why */}
      <Block n="2" title="Why this route" required>
        <div className="flex flex-wrap gap-2">
          {REASON_OPTIONS.map((o) => (
            <Pill key={o.value} active={d.reasons.includes(o.value)} onClick={() => set({ reasons: toggle(d.reasons, o.value) })} disabled={disabled}>
              {o.label}
            </Pill>
          ))}
        </div>
        <textarea
          rows={3}
          maxLength={2000}
          value={d.details}
          onChange={(e) => set({ details: e.target.value })}
          disabled={disabled}
          placeholder="Details: e.g. charterer does not accept transit through High Risk Areas."
          className={cn(inputCls, "mt-3")}
        />
      </Block>

      {/* 3 Risks */}
      <Block n="3" title="Risks accepted and how they're handled" required={d.risksAccepted.some((r) => r.status === "avoid")}>
        {d.risksAccepted.length === 0 ? (
          <p className="text-sm text-slate-500">No flagged points on this route.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {d.risksAccepted.map((r) => {
              const p = (selected?.pointsToWatch || []).find((x) => x.ref === r.ref);
              const [cls, label] = STATUS_BADGE[r.status] || STATUS_BADGE.caution;
              const missing = r.status === "avoid" && !r.mitigations.length;
              return (
                <li key={r.ref} className={cn("rounded-md border p-4", missing ? "border-risk-high/40 bg-risk-high-soft/40" : "border-slate-200")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">
                        {fmtUTC(p?.eta)}
                        {p?.reasons?.length ? ` · ${p.reasons.join("; ")}` : ""}
                      </p>
                    </div>
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>{label}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {MITIGATION_OPTIONS.map((m) => (
                      <Pill
                        key={m.value}
                        active={r.mitigations.includes(m.value)}
                        onClick={() => setRisk(r.ref, { mitigations: toggle(r.mitigations, m.value) })}
                        disabled={disabled}
                      >
                        {m.label}
                      </Pill>
                    ))}
                  </div>
                  <input
                    value={r.note}
                    maxLength={500}
                    onChange={(e) => setRisk(r.ref, { note: e.target.value })}
                    disabled={disabled}
                    placeholder="Note: e.g. master to review forecast 48 h before arrival"
                    className={cn(inputCls, "mt-3")}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Block>

      {/* 4 Alternatives */}
      <Block n="4" title="Why not the other routes" required={others.length > 0}>
        {d.alternativesRejected.length === 0 ? (
          <p className="text-sm text-slate-500">There are no other routes to compare.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {d.alternativesRejected.map((a) => {
              const alt = others.find((o) => routeKey(o) === a.routeKey);
              return (
                <li key={a.routeKey} className="rounded-md border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">{routeName(alt || a)}</p>
                  {alt && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {usd(alt.totalCostUsd)} · {daysToBerth(alt)} days · {alt.flags?.avoid || 0} Avoid ·{" "}
                      {compareRoutes(alt, selected)
                        .map((i) => i.text)
                        .join(", ")}{" "}
                      than your choice
                    </p>
                  )}
                  <input
                    value={a.reason}
                    maxLength={1000}
                    onChange={(e) => setAlt(a.routeKey, e.target.value)}
                    disabled={disabled}
                    placeholder="Why this route was not chosen"
                    className={cn(inputCls, "mt-3")}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Block>

      {/* 5 Deadline */}
      {late && (
        <Block n="5" title="Deadline impact" required>
          <p className="mb-3 flex items-center gap-2 text-sm text-danger">
            <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />
            This route reaches the berth {Math.abs(selected.deadlineGapDays ?? 0)} days after the deadline.
          </p>
          <p className="mb-2 text-sm font-medium text-slate-700">Has the customer been informed?</p>
          <div className="flex flex-wrap gap-2">
            {[
              ["Yes", "Yes"],
              ["No", "No"],
              ["NA", "Not applicable"],
            ].map(([v, l]) => (
              <Pill
                key={v}
                active={d.deadline.customerInformed === v}
                onClick={() => set({ deadline: { ...d.deadline, customerInformed: v } })}
                disabled={disabled}
              >
                {l}
              </Pill>
            ))}
          </div>
          <input
            value={d.deadline.note}
            maxLength={500}
            onChange={(e) => set({ deadline: { ...d.deadline, note: e.target.value } })}
            disabled={disabled}
            placeholder="e.g. consignee agreed a new delivery window on 10 Dec"
            className={cn(inputCls, "mt-3")}
          />
        </Block>
      )}

      {/* 6 Assumptions */}
      <Block n={late ? "6" : "5"} title="Assumptions and notes">
        <textarea
          rows={2}
          maxLength={1000}
          value={d.assumptions}
          onChange={(e) => set({ assumptions: e.target.value })}
          disabled={disabled}
          placeholder="e.g. fuel price as per 10 Dec quote; Suez toll is an estimate"
          className={inputCls}
        />
      </Block>
    </section>
  );
}