"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  TbPlus,
  TbSearch,
  TbRefresh,
  TbAlertTriangle,
  TbShip,
  TbArrowRight,
  TbEye,
  TbPencil,
  TbPlayerPlay,
  TbFlag,
  TbClock,
  TbInbox,
} from "react-icons/tb";

const cn = (...c) => c.filter(Boolean).join(" ");
const norm = (s) => String(s || "").replace(/\s/g, ""); // "In Transit" → "InTransit"

const TABS = [
  { key: "all", label: "All" },
  { key: "Draft", label: "Drafts" },
  { key: "Submitted", label: "Pending" },
  { key: "Approved", label: "Approved" },
  { key: "Rejected", label: "Rejected" },
  { key: "InTransit", label: "In transit" },
  { key: "Completed", label: "Completed" },
];

const BADGE = {
  Draft: "bg-slate-100 text-slate-700",
  Submitted: "bg-warning-soft text-warning-strong",
  Approved: "bg-success-soft text-success",
  Rejected: "bg-danger-soft text-danger",
  InTransit: "bg-sea-100 text-sea-700",
  Completed: "bg-sea-700 text-white",
  Cancelled: "bg-slate-100 text-slate-500",
};

const LABEL_CHIP = {
  Fastest: "bg-sea-100 text-sea-700",
  Safest: "bg-success-soft text-success",
  Cheapest: "bg-warning-soft text-warning-strong",
};

const SORTS = [
  { key: "updated", label: "Last updated" },
  { key: "departure", label: "Departure date" },
  { key: "cost", label: "Total cost" },
  { key: "voyageNo", label: "Voyage no." },
];

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
const usdShort = (n) => {
  if (n == null) return "—";
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
};
const timeAgo = (d) => {
  if (!d) return "—";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days < 7 ? `${days} d ago` : fmtDay(d);
};

/* ---------- Small pieces ---------- */
function StatusBadge({ status, label }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", BADGE[norm(status)] || BADGE.Draft)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label || status}
    </span>
  );
}

function RouteChips({ labels }) {
  if (!labels?.length) return <span className="text-sm text-slate-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {labels.map((l) => (
        <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", LABEL_CHIP[l] || "bg-slate-100 text-slate-600")}>
          {l}
        </span>
      ))}
    </div>
  );
}

function RowActions({ v, busy, onAction }) {
  const s = norm(v.status);
  const open = `/planner/voyages/new?draft=${v._id}`;
  const linkCls = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition-colors";

  if (s === "Draft")
    return (
      <Link href={open} className={cn(linkCls, "bg-sea-500 text-white hover:bg-sea-600")}>
        <TbPencil className="h-4 w-4" aria-hidden="true" /> Continue
      </Link>
    );
  if (s === "Rejected")
    return (
      <Link href={open} className={cn(linkCls, "bg-danger text-white hover:opacity-90")}>
        <TbPencil className="h-4 w-4" aria-hidden="true" /> Fix & resubmit
      </Link>
    );

  const view = (
    <Link href={open} className={cn(linkCls, "border border-sea-200 bg-white text-sea-700 hover:bg-sea-50")}>
      <TbEye className="h-4 w-4" aria-hidden="true" /> View
    </Link>
  );

  if (s === "Approved" || s === "InTransit") {
    const start = s === "Approved";
    return (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(v, start ? "start" : "complete")}
          className={cn(linkCls, "cursor-pointer bg-sea-500 text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60")}
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
          ) : start ? (
            <TbPlayerPlay className="h-4 w-4" aria-hidden="true" />
          ) : (
            <TbFlag className="h-4 w-4" aria-hidden="true" />
          )}
          {start ? "Start voyage" : "Mark completed"}
        </button>
        {view}
      </div>
    );
  }
  return view;
}

/* ---------- Page ---------- */
export default function MyVoyagesPage() {
  const [voyages, setVoyages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("updated");
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/voyages", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't load your voyages");
      setVoyages(data.voyages || data.rows || []);
    } catch (e) {
      setError(e.message || "Couldn't load your voyages");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* Counts per tab */
  const counts = useMemo(() => {
    const c = { all: voyages.length };
    for (const v of voyages) c[norm(v.status)] = (c[norm(v.status)] || 0) + 1;
    return c;
  }, [voyages]);

  /* Filter + search + sort */
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = voyages.filter((v) => tab === "all" || norm(v.status) === tab);
    if (q) {
      list = list.filter((v) =>
        [v.voyageNo, v.title, v.vesselName, v.originName, v.destinationName, v.statusLabel]
          .filter(Boolean)
          .some((x) => String(x).toLowerCase().includes(q))
      );
    }
    const time = (d) => (d ? new Date(d).getTime() : 0);
    const sorters = {
      updated: (a, b) => time(b.updatedAt) - time(a.updatedAt),
      departure: (a, b) => time(a.departureDate) - time(b.departureDate),
      cost: (a, b) => (b.totalCostUsd ?? -1) - (a.totalCostUsd ?? -1),
      voyageNo: (a, b) => String(b.voyageNo).localeCompare(String(a.voyageNo)),
    };
    return [...list].sort(sorters[sort]);
  }, [voyages, tab, query, sort]);

  /* Start / complete */
  const onAction = async (v, action) => {
    const msg = action === "start" ? `Start ${v.voyageNo}? It will move to In transit.` : `Mark ${v.voyageNo} as completed?`;
    if (!window.confirm(msg)) return;
    setBusyId(v._id);
    setNotice("");
    setError("");
    try {
      const res = await fetch(`/api/voyages/${v._id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't update the voyage");
      setNotice(action === "start" ? `${v.voyageNo} is now in transit.` : `${v.voyageNo} marked as completed.`);
      await load();
    } catch (e) {
      setError(e.message || "Couldn't update the voyage");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">My Voyages</h1>
          <p className="mt-1 text-base text-slate-500">Drafts, voyages waiting for approval, and voyages at sea, all in one place.</p>
        </div>
        <Link
          href="/planner/voyages/new"
          className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sea-600"
        >
          <TbPlus className="h-4 w-4" aria-hidden="true" />
          Plan new route
        </Link>
      </div>

      {/* Tabs */}
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                active ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-sea-200 hover:bg-sea-50"
              )}
            >
              {t.label}
              <span className={cn("rounded-full px-1.5 text-xs", active ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{counts[t.key] || 0}</span>
            </button>
          );
        })}
      </div>

      {/* Search + sort */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search voyage no, vessel, port…"
            className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
          />
        </label>
        <div className="flex gap-2">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                Sort: {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            title="Refresh"
            className="inline-flex cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-slate-600 hover:bg-sea-50 disabled:opacity-60"
          >
            <TbRefresh className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Banners */}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}
      {notice && <div className="rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">{notice}</div>}

      {/* Content */}
      {loading && !voyages.length ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
            {voyages.length ? <TbInbox className="h-6 w-6" aria-hidden="true" /> : <TbShip className="h-6 w-6" aria-hidden="true" />}
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">{voyages.length ? "No voyages match" : "No voyages yet"}</h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {voyages.length ? "Try another tab or clear the search." : "Plan your first route. It's saved here as a draft once you reach Cost & ETA."}
          </p>
          {!voyages.length && (
            <Link href="/planner/voyages/new" className="mt-4 inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
              Plan a route <TbArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:block">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-sea-50">
                <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Voyage</th>
                  <th className="px-4 py-3">Vessel</th>
                  <th className="px-4 py-3">Departure</th>
                  <th className="px-4 py-3">At berth</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((v) => (
                  <tr key={v._id} className="align-top hover:bg-sea-50/40">
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-sea-900">{v.voyageNo}</p>
                      <p className="text-sm text-slate-600">{v.originName} → {v.destinationName}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                        <TbClock className="h-3.5 w-3.5" aria-hidden="true" /> Updated {timeAgo(v.updatedAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{v.vesselName}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{fmtDay(v.departureDate)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">
                      {fmtDay(v.berthEta)}
                      {v.meetsDeadline === false && <p className="text-xs font-semibold text-danger">After deadline</p>}
                    </td>
                    <td className="px-4 py-3">
                      <RouteChips labels={v.routeLabels} />
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-slate-900">{usdShort(v.totalCostUsd)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={v.status} label={v.statusLabel} />
                      {norm(v.status) === "Rejected" && v.adminComment && (
                        <p className="mt-1 max-w-[14rem] text-xs text-danger" title={v.adminComment}>
                          “{v.adminComment.length > 60 ? `${v.adminComment.slice(0, 60)}…` : v.adminComment}”
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <RowActions v={v} busy={busyId === v._id} onAction={onAction} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet cards */}
          <div className="flex flex-col gap-3 lg:hidden">
            {rows.map((v) => (
              <div key={v._id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-sea-900">{v.voyageNo}</p>
                    <p className="text-base font-medium text-slate-900">{v.originName} → {v.destinationName}</p>
                    <p className="text-sm text-slate-500">{v.vesselName}</p>
                  </div>
                  <StatusBadge status={v.status} label={v.statusLabel} />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    ["Departure", fmtDay(v.departureDate)],
                    ["At berth", fmtDay(v.berthEta)],
                    ["Cost", usdShort(v.totalCostUsd)],
                  ].map(([k, val]) => (
                    <div key={k} className="rounded-md bg-sea-50 px-2.5 py-2">
                      <p className="text-xs text-slate-500">{k}</p>
                      <p className="text-sm font-semibold text-sea-900">{val}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3">
                  <RouteChips labels={v.routeLabels} />
                </div>
                {v.meetsDeadline === false && <p className="mt-2 text-xs font-semibold text-danger">Reaches berth after the deadline</p>}
                {norm(v.status) === "Rejected" && v.adminComment && (
                  <p className="mt-2 rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">Admin: {v.adminComment}</p>
                )}

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-400">Updated {timeAgo(v.updatedAt)}</span>
                  <RowActions v={v} busy={busyId === v._id} onAction={onAction} />
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-400">
            Showing {rows.length} of {voyages.length} voyage{voyages.length === 1 ? "" : "s"}
          </p>
        </>
      )}
    </div>
  );
}