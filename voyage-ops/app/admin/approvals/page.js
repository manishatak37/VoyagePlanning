"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TbSearch, TbRefresh, TbAlertTriangle, TbClock, TbInbox } from "react-icons/tb";
import { cn, usdShort, fmtDay, waitingFor, timeAgo } from "@/lib/format";

const CHIP = {
  Fastest: "bg-sea-100 text-sea-700",
  Safest: "bg-success-soft text-success",
  Cheapest: "bg-warning-soft text-warning-strong",
};

function Labels({ labels }) {
  return (
    <span className="flex flex-wrap gap-1">
      {(labels || []).map((l) => (
        <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[l] || "bg-slate-100 text-slate-600")}>
          {l}
        </span>
      ))}
    </span>
  );
}

export default function ApprovalsPage() {
  const [tab, setTab] = useState("pending");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, reviewed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async (t) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/approvals?tab=${t}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load approvals");
      setRows(d.rows || []);
      setCounts(d.counts || { pending: 0, reviewed: 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.voyageNo, r.planner, r.vesselName, r.originName, r.destinationName].filter(Boolean).some((x) => String(x).toLowerCase().includes(q))
    );
  }, [rows, query]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-sea-900">Approvals</h1>
        <p className="mt-1 text-base text-slate-500">Review submitted voyages, oldest first.</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1">
          {[
            ["pending", "Pending", counts.pending],
            ["reviewed", "Reviewed", counts.reviewed],
          ].map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                tab === key ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-sea-50"
              )}
            >
              {label}
              <span className={cn("rounded-full px-1.5 text-xs", tab === key ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{n}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <label className="relative flex-1 sm:w-72">
            <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search voyage, planner, vessel…"
              className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
            />
          </label>
          <button
            type="button"
            onClick={() => load(tab)}
            title="Refresh"
            className="inline-flex cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 text-slate-600 hover:bg-sea-50"
          >
            <TbRefresh className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      {loading && !rows.length ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
            <TbInbox className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">{tab === "pending" ? "Nothing to review" : "No reviews yet"}</h2>
          <p className="mt-1 text-sm text-slate-500">{tab === "pending" ? "New submissions will appear here." : "Approved and rejected voyages will appear here."}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shown.map((r) => (
            <div key={r.key || r._id} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-semibold text-sea-900">{r.voyageNo}</p>
                  {r.round > 1 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Round {r.round}</span>}
                  {r.kind === "Replan" && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-strong">Replan</span>}
                  {tab === "reviewed" && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        r.outcome === "Approved" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
                      )}
                    >
                      {r.outcome}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700">
                  {r.originName} → {r.destinationName} · {r.vesselName}
                </p>
                <p className="text-sm text-slate-500">by {r.planner}</p>
                {tab === "reviewed" && r.comment && <p className="mt-1 text-sm text-slate-600">“{r.comment}”</p>}
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4 lg:w-[34rem]">
                <div>
                  <p className="text-xs text-slate-500">Route</p>
                  <Labels labels={r.routeLabels} />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cost</p>
                  <p className="font-semibold text-slate-900">{usdShort(r.totalCostUsd)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">At berth</p>
                  <p className="text-slate-900">{fmtDay(r.berthEta)}</p>
                  {r.meetsDeadline === false && <p className="text-xs font-semibold text-danger">Misses deadline</p>}
                </div>
                <div>
                  <p className="text-xs text-slate-500">Flags</p>
                  <p className="text-slate-900">
                    {r.flags?.avoid ? <span className="text-risk-high">{r.flags.avoid} Avoid</span> : null}
                    {r.flags?.avoid && r.flags?.caution ? " · " : ""}
                    {r.flags?.caution ? <span className="text-warning-strong">{r.flags.caution} Caution</span> : null}
                    {!r.flags?.avoid && !r.flags?.caution && <span className="text-success">Clear</span>}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 lg:w-44 lg:flex-col lg:items-end">
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <TbClock className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab === "pending" ? `waiting ${waitingFor(r.submittedAt)}` : `${r.reviewer} · ${timeAgo(r.reviewedAt)}`}
                </span>
                <Link
                  href={`/admin/voyages/${r._id}`}
                  className={cn(
                    "rounded-md px-4 py-2 text-sm font-semibold",
                    tab === "pending" ? "bg-sea-500 text-white hover:bg-sea-600" : "border border-sea-200 bg-white text-sea-700 hover:bg-sea-50"
                  )}
                >
                  {tab === "pending" ? "Review" : "View"}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}