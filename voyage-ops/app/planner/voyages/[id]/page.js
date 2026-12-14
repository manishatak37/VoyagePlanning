"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { TbArrowLeft, TbPlayerPlay, TbFlag, TbPencil, TbAlertTriangle, TbClock, TbBell, TbCircleCheck, TbRoute } from "react-icons/tb";
import StatusBadge from "@/components/ui/StatusBadge";
import StatusTimeline from "@/components/voyage/StatusTimeline";
import ScheduleTable from "@/components/voyage/ScheduleTable";
import VoyageActionDialog from "@/components/voyage/VoyageActionDialog";
import DecisionView from "@/components/admin/DecisionView";
import { cn, fmtDay, fmtDateTime, usdShort, timeAgo, daysBetween } from "@/lib/format";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";

const ReviewMap = dynamic(() => import("@/components/admin/ReviewMap"), {
  ssr: false,
  loading: () => <div className="h-96 animate-pulse rounded-xl bg-sea-50" />,
});

const ROUTE_COLOR = { Fastest: "#1d6fa5", Safest: "#16a34a", Cheapest: "#d97706" };
const FLAG_COLOR = { nogo: "#dc2626", avoid: "#ea580c", caution: "#d97706" };

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-200 px-6 py-4 text-lg font-semibold text-slate-900">{title}</h2>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

const delayLabel = (h) => {
  if (h == null) return "—";
  if (Math.abs(h) < 1) return "On time";
  const t = Math.abs(h) >= 24 ? `${(Math.abs(h) / 24).toFixed(1)} d` : `${Math.round(Math.abs(h))} h`;
  return `${t} ${h > 0 ? "late" : "early"}`;
};

function VoyageDetailInner() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null); // "start" | "complete"
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/voyages/${id}/view`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load the voyage");
      setData(d);
      return d;
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Load, then open the popup if we came from "Start voyage" / "Mark completed" in My Voyages
  useEffect(() => {
    load().then((d) => {
      const a = new URLSearchParams(window.location.search).get("action");
      const s = d?.voyage?.status;
      if ((a === "start" && s === "Approved") || (a === "complete" && s === "Active")) setDialog(a);
    });
  }, [load]);

  const v = data?.voyage;
  const schedule = data?.schedule || [];
  const route = v?.activeRoute?.path?.length ? v.activeRoute : v?.selected;

  const map = useMemo(() => {
    const coords = schedule.filter((s) => s.lat != null).map((s) => [s.lat, s.lng]);
    const routes = coords.length
      ? [{ key: "active", coords, color: ROUTE_COLOR[route?.labels?.[0]] || "#1d6fa5", chosen: true, label: (route?.labels || []).join(" · ") }]
      : [];
    const markers = [];
    const first = schedule[0];
    const last = schedule[schedule.length - 1];
    if (first?.lat != null) markers.push({ key: "o", lat: first.lat, lng: first.lng, color: "#0c4a6e", size: 8, label: `Origin: ${first.name}` });
    if (last?.lat != null) markers.push({ key: "d", lat: last.lat, lng: last.lng, color: "#0c4a6e", size: 8, label: `Destination: ${last.name}` });
    schedule.forEach((s, i) => {
      if (s.flag && s.lat != null) markers.push({ key: `f${i}`, lat: s.lat, lng: s.lng, color: FLAG_COLOR[s.flag] || "#d97706", label: `${s.name} · ${s.flag}` });
    });
    return { routes, markers };
  }, [schedule, route]);

  const runAction = async (at) => {
    setBusy(true);
    setActionError("");
    try {
      const res = await fetch(`/api/voyages/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: dialog, at }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't update the voyage");
      setNotice(dialog === "start" ? "Voyage started. It's now in transit." : "Voyage marked as completed.");
      setDialog(null);
      window.history.replaceState(null, "", `/planner/voyages/${id}`);
      await load();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-10 w-72 animate-pulse rounded bg-slate-200" />
        <div className="h-96 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }
  if (error || !v) {
    return (
      <div className="flex flex-col gap-4">
        <Link href="/planner/voyages" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
          <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> My Voyages
        </Link>
        <div role="alert" className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          {error || "Voyage not found"}
        </div>
      </div>
    );
  }

  const status = v.status;
  const editable = status === "Draft" || status === "Optimized" || status === "Rejected";
  const started = !!v.startedAt;
  const plannedBerth = v.activeRoute?.berthEta || v.selected?.berthEta;
  const plannedDays = daysBetween(v.departureDate, plannedBerth);

  const facts = [
    ["Planned departure", fmtDay(v.departureDate)],
    ["Started", started ? fmtDateTime(v.startedAt) : "—"],
    ["Planned at berth", fmtDateTime(plannedBerth)],
    ["Actual arrival", v.arrival?.actualAt ? fmtDateTime(v.arrival.actualAt) : "—"],
    ["Planned days", plannedDays != null ? `${plannedDays.toFixed(1)} d` : "—"],
    ["Arrival vs plan", delayLabel(v.arrival?.delayHours)],
    ["Total cost", usdShort(route?.totalCostUsd)],
    ["CO₂", `${Math.round(route?.co2Tons || 0).toLocaleString("en-US")} t`],
  ];

  let action = null;
  if (editable) {
    action = (
      <Link href={`/planner/voyages/new?draft=${v._id}`} className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
        <TbPencil className="h-4 w-4" aria-hidden="true" /> {status === "Rejected" ? "Fix & resubmit" : "Continue editing"}
      </Link>
    );
  } else if (status === "Approved") {
    action = (
      <button type="button" onClick={() => setDialog("start")} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
        <TbPlayerPlay className="h-4 w-4" aria-hidden="true" /> Start voyage
      </button>
    );
  } else if (status === "Active") {
    action = (
      <div className="flex flex-wrap gap-2">
        <Link href={`/planner/voyages/${v._id}/replan`} className="inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
          <TbRoute className="h-4 w-4" aria-hidden="true" /> Replan
        </Link>
        <button type="button" onClick={() => setDialog("complete")} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
          <TbFlag className="h-4 w-4" aria-hidden="true" /> Mark completed
        </button>
      </div>
    );
  } else if (status === "Submitted" || status === "ReplanProposed") {
    action = (
      <span className="inline-flex items-center gap-2 rounded-md bg-warning-soft px-4 py-2.5 text-sm font-semibold text-warning-strong">
        <TbClock className="h-4 w-4" aria-hidden="true" /> Waiting for Admin approval
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href="/planner/voyages" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
        <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> My Voyages
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-sea-900">{v.voyageNo}</h1>
            <StatusBadge status={status} />
          </div>
          <p className="mt-1 text-base text-slate-600">
            {v.origin?.name || "—"} → {v.destination?.name || "—"} · {v.vessel?.name}
            {v.vessel?.type ? ` (${v.vessel.type})` : ""}
          </p>
        </div>
        {action}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <TbCircleCheck className="h-4 w-4" aria-hidden="true" /> {notice}
        </div>
      )}

      {data.disruptions?.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          {data.disruptions.map((d) => (
            <p key={d._id} className="flex items-start gap-2">
              <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold">Affected by: {d.title}</span> ({d.type}, since {fmtDay(d.validFrom)}
                {d.validTo ? `, until ${fmtDay(d.validTo)}` : ""}){d.message ? ` · ${d.message}` : ""}
              </span>
            </p>
          ))}
          {status === "Active" && <p className="font-medium">Replan this voyage to avoid it (Replan button coming in the next step).</p>}
          {status === "Approved" && <p className="font-medium">Review the route before starting the voyage.</p>}
        </div>
      )}

      {(() => {
        const rp = [...(v.replans || [])].reverse().find((r) => r.status === "Pending");
        if (!rp) return null;
        return (
          <div className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
            <p className="font-semibold">Replan waiting for Admin approval</p>
            <p className="mt-1">
              From {rp.from.name} · {(rp.selected?.labels || []).join(" · ")}
              {rp.selected?.canalsUsed?.length ? ` via ${rp.selected.canalsUsed.join(", ")}` : ""} · new arrival {fmtDateTime(rp.selected?.berthEta)}
            </p>
            <p className="mt-1">The ship follows the current route until it's approved. “Mark completed” is locked meanwhile.</p>
          </div>
        );
      })()}

      {status === "Rejected" && v.adminComment && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Rejected by Admin:</span> {v.adminComment}
          </span>
        </div>
      )}
      {status === "Approved" && v.adminComment && (
        <div className="rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <span className="font-semibold">Admin note:</span> {v.adminComment}
        </div>
      )}

      {/* Timeline */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <StatusTimeline status={status} history={data.history} createdAt={v.createdAt} />
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(([k, val]) => (
          <div key={k} className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">{k}</p>
            <p className={cn("text-sm font-semibold", k === "Arrival vs plan" && v.arrival?.delayHours > 24 ? "text-danger" : "text-sea-900")}>{val}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Section title={started ? "Active route" : "Planned route"}>
            <ReviewMap routes={map.routes} markers={map.markers} />
            <p className="mt-2 text-sm text-slate-600">
              {(route?.labels || []).join(" · ")} · {Math.round(route?.distanceNm || 0).toLocaleString("en-US")} nm
              {route?.canalsUsed?.length ? ` · via ${route.canalsUsed.join(", ")}` : ""}
              {v.activeRoute?.version > 1 ? ` · version ${v.activeRoute.version} (${v.activeRoute.reason})` : ""}
            </p>
          </Section>

          <Section title="Schedule">
            <ScheduleTable schedule={schedule} />
          </Section>

          {v.decision?.summary && (
            <Section title="Decision">
              <DecisionView decision={v.decision} missesDeadline={v.selected?.meetsDeadline === false} />
            </Section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Alerts">
            {!data.alerts?.length ? (
              <p className="text-sm text-slate-500">No alerts for this voyage.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.alerts.map((a) => (
                  <li key={a._id} className="flex gap-3">
                    <TbBell
                      className={cn("mt-0.5 h-4 w-4 shrink-0", a.severity === "High" ? "text-danger" : a.severity === "Medium" ? "text-warning-strong" : "text-sea-500")}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm text-slate-800">{a.message}</p>
                      <p className="text-xs text-slate-400">{timeAgo(a.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="History">
            <ol className="flex flex-col gap-3">
              {[...(data.history || [])].reverse().map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sea-400" />
                  <div>
                    <p className="text-sm text-slate-800">
                      <span className="font-medium">{h.from || "—"}</span> → <span className="font-medium">{h.to}</span> by {h.byName}
                    </p>
                    {h.comment && <p className="text-sm text-slate-600">{h.comment}</p>}
                    <p className="text-xs text-slate-400">{fmtDateTime(h.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      </div>

      <VoyageActionDialog
        mode={dialog}
        voyageNo={v.voyageNo}
        plannedAt={dialog === "start" ? v.departureDate : plannedBerth}
        minAt={v.startedAt}
        onClose={() => {
          setDialog(null);
          setActionError("");
        }}
        onConfirm={runAction}
        busy={busy}
        error={actionError}
      />
    </div>
  );
}

export default function VoyageDetailPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <VoyageDetailInner />
    </Suspense>
  );
}