"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TbClipboardCheck, TbCircleCheck, TbShip, TbCircleX, TbArrowRight, TbRefresh, TbAlertTriangle, TbClock } from "react-icons/tb";
import StatusBadge from "@/components/ui/StatusBadge";
import { cn, usdShort, fmtDay, timeAgo, waitingFor } from "@/lib/format";

const ACTION_LABEL = {
  VOYAGE_CREATED: "created",
  VOYAGE_UPDATED: "updated",
  VOYAGE_SUBMITTED: "submitted",
  VOYAGE_APPROVED: "approved",
  VOYAGE_REJECTED: "rejected",
  VOYAGE_STARTED: "started",
  VOYAGE_COMPLETED: "completed",
  DISRUPTION_CREATED: "created disruption",
  DISRUPTION_RESOLVED: "resolved disruption",
};

function Card({ title, action, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/summary", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load the dashboard");
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const c = data?.counts || {};
  const tiles = [
    { label: "Pending approval", value: c.pending, icon: TbClipboardCheck, tone: "bg-warning-soft text-warning-strong", href: "/admin/approvals" },
    { label: "Approved, not sailed", value: c.approved, icon: TbCircleCheck, tone: "bg-success-soft text-success" },
    { label: "In transit", value: c.inTransit, icon: TbShip, tone: "bg-sea-100 text-sea-700" },
    { label: "Rejected (30 days)", value: c.rejected30, icon: TbCircleX, tone: "bg-danger-soft text-danger" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">Admin dashboard</h1>
          <p className="mt-1 text-base text-slate-500">Approve voyages and keep an eye on the fleet.</p>
        </div>
        <button
          type="button"
          onClick={load}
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

      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, tone, href }) => {
          const inner = (
            <>
              <span className={cn("grid h-10 w-10 place-items-center rounded-lg", tone)}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-3xl font-bold text-sea-900">{loading && !data ? "–" : value ?? 0}</p>
              <p className="text-sm text-slate-500">{label}</p>
            </>
          );
          return href ? (
            <Link key={label} href={href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sea-200 hover:shadow-md">
              {inner}
            </Link>
          ) : (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              {inner}
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Waiting for you */}
          <Card
            title="Waiting for your approval"
            action={
              <Link href="/admin/approvals" className="inline-flex items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
                Open queue <TbArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          >
            {!data?.pending?.length ? (
              <p className="text-sm text-slate-500">{loading ? "Loading…" : "Nothing waiting. All caught up."}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.pending.map((v) => (
                  <li key={v._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-sea-900">
                        {v.voyageNo} <span className="font-normal text-slate-500">· {v.planner}</span>
                        {v.round > 1 && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Round {v.round}</span>}
                      </p>
                      <p className="text-sm text-slate-600">
                        {v.originName} → {v.destinationName} · {v.vesselName} · {usdShort(v.totalCostUsd)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <TbClock className="h-3.5 w-3.5" aria-hidden="true" /> waiting {waitingFor(v.submittedAt)}
                      </span>
                      <Link href={`/admin/voyages/${v._id}`} className="rounded-md bg-sea-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sea-600">
                        Review
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* At sea */}
          <Card title="At sea">
            {!data?.inTransit?.length ? (
              <p className="text-sm text-slate-500">{loading ? "Loading…" : "No voyages in transit."}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.inTransit.map((v) => (
                  <li key={v._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-sea-900">
                        {v.voyageNo} <span className="font-normal text-slate-500">· {v.vesselName}</span>
                      </p>
                      <p className="text-sm text-slate-600">
                        {v.originName} → {v.destinationName}
                      </p>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={v.status} />
                      <p className="mt-1 text-xs text-slate-500">At berth {fmtDay(v.berthEta)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* Activity */}
        <Card title="Recent activity">
          {!data?.activity?.length ? (
            <p className="text-sm text-slate-500">{loading ? "Loading…" : "No activity yet."}</p>
          ) : (
            <ol className="flex flex-col gap-4">
              {data.activity.map((a) => (
                <li key={a._id} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sea-400" />
                  <div>
                    <p className="text-sm text-slate-700">
                      <span className="font-semibold text-slate-900">{a.by}</span> {ACTION_LABEL[a.action] || a.action.toLowerCase().replace(/_/g, " ")}{" "}
                      {(a.details?.voyageNo || a.details?.title) && <span className="font-medium text-sea-700">{a.details.voyageNo || a.details.title}</span>}
                    </p>
                    <p className="text-xs text-slate-400">{timeAgo(a.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}