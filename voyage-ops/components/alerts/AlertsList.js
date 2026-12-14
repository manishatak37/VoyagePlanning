"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TbArrowRight, TbBellOff, TbAlertTriangle, TbRefresh } from "react-icons/tb";
import { cn, timeAgo } from "@/lib/format";

const DOT = { High: "bg-danger", Medium: "bg-warning", Low: "bg-sea-400" };
const TYPE_LABEL = {
  ApprovalRequest: "Approval",
  ApprovalDecision: "Decision",
  Disruption: "Disruption",
  VoyageUpdate: "Voyage update",
  Weather: "Weather",
  Piracy: "Piracy",
  Delay: "Delay",
  DeadlineRisk: "Deadline",
  NodeClosed: "Closure",
  RiskSpike: "Risk",
};

// role: "Planner" | "Admin"
export default function AlertsList({ role }) {
  const [alerts, setAlerts] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const voyageHref = (id) => (role === "Admin" ? `/admin/voyages/${id}` : `/planner/voyages/${id}`);
  const actionText = (a) => (role === "Admin" && a.type === "ApprovalRequest" ? "Review" : "Open voyage");

  const load = useCallback(async (before) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/alerts${before ? `?before=${encodeURIComponent(before)}` : ""}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load alerts");
      setAlerts((prev) => (before ? [...prev, ...d.alerts] : d.alerts));
      setHasMore(d.hasMore);

      // First load: mark everything as read, then tell the TopBar to refresh its badge
      if (!before && d.unreadCount > 0) {
        await fetch("/api/alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "markAllRead" }),
        }).catch(() => {});
        window.dispatchEvent(new Event("alerts:read"));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">Alerts</h1>
          <p className="mt-1 text-base text-slate-500">Latest updates on your voyages, newest first.</p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50 disabled:opacity-60"
        >
          <TbRefresh className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      {loading && !alerts.length ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : !alerts.length ? (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
            <TbBellOff className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">No alerts yet</h2>
          <p className="mt-1 text-sm text-slate-500">You'll see approvals, disruptions and voyage updates here.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {alerts.map((a) => (
            <li key={a._id} className={cn("flex flex-wrap items-start gap-3 px-5 py-4", !a.isRead && "bg-sea-50/60")}>
              <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", DOT[a.severity] || DOT.Low)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {!a.isRead && <span className="rounded-full bg-sea-500 px-2 py-0.5 font-bold text-white">NEW</span>}
                  <span className="font-semibold text-slate-600">{TYPE_LABEL[a.type] || a.type}</span>
                  <span className="text-slate-400">· {timeAgo(a.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm text-slate-800">{a.message}</p>
              </div>
              {a.voyageId && (
                <Link href={voyageHref(a.voyageId)} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
                  {actionText(a)} <TbArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={() => load(alerts[alerts.length - 1]?.createdAt)}
          disabled={loading}
          className="mx-auto cursor-pointer rounded-md border border-sea-200 bg-white px-5 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50 disabled:opacity-60"
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}