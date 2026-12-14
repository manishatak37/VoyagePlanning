"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { TbArrowLeft, TbAlertTriangle, TbClock, TbCircleCheck, TbCircleX } from "react-icons/tb";
import StatusBadge from "@/components/ui/StatusBadge";
import RouteCompareTable from "@/components/admin/RouteCompareTable";
import DecisionView from "@/components/admin/DecisionView";
import ReviewPanel from "@/components/admin/ReviewPanel";
import { pickSelectedRoute } from "@/lib/voyageView";
import { cn, fmtDay, fmtDateTime, usdShort, timeAgo, hoursSince, daysBetween } from "@/lib/format";
import VoyageActionDialog from "@/components/voyage/VoyageActionDialog";

const ReviewMap = dynamic(() => import("@/components/admin/ReviewMap"), {
  ssr: false,
  loading: () => <div className="h-96 animate-pulse rounded-xl bg-sea-50" />,
});



const ROUTE_COLOR = { Fastest: "#1d6fa5", Safest: "#16a34a", Cheapest: "#d97706" };
const STATUS_COLOR = { nogo: "#dc2626", avoid: "#ea580c", caution: "#d97706" };
const STATUS_BADGE = {
  nogo: ["bg-danger-soft text-danger", "No-go"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
};
const OLD_HOURS = 24;

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-200 px-6 py-4 text-lg font-semibold text-slate-900">{title}</h2>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

const reasonText = (r) => (typeof r === "string" ? r : r?.text || r?.message || r?.label || "");

export default function AdminReviewPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/voyages/${id}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load the voyage");
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const v = data?.voyage;
  const nodes = data?.nodes || {};
  const options = v?.routeOptions || [];
  const selected = v ? pickSelectedRoute(v) : null;

  /* Map data */
  const map = useMemo(() => {
    if (!v) return { routes: [], markers: [] };
    const coordsOf = (path) => (path || []).map((p) => nodes[String(p)]).filter(Boolean).map((n) => [n.lat, n.lng]);
    const routes = options.map((o) => ({
      key: String(o._id),
      coords: coordsOf(o.path),
      color: ROUTE_COLOR[o.labels?.[0]] || "#64748b",
      chosen: selected && String(o._id) === String(selected._id),
      label: `${(o.labels || []).join(" · ")} · ${usdShort(o.totalCostUsd)}`,
    }));
    const markers = [];
    const first = selected?.path?.[0] && nodes[String(selected.path[0])];
    const last = selected?.path?.length && nodes[String(selected.path[selected.path.length - 1])];
    if (first) markers.push({ key: "origin", ...first, color: "#0c4a6e", label: `Origin: ${first.name}`, size: 8 });
    if (last) markers.push({ key: "dest", ...last, color: "#0c4a6e", label: `Destination: ${last.name}`, size: 8 });
    for (const p of selected?.pointsToWatch || []) {
      const n = nodes[String(p.ref)];
      if (n && STATUS_COLOR[p.status]) markers.push({ key: `w-${p.ref}`, ...n, color: STATUS_COLOR[p.status], label: `${p.name || n.name} · ${p.status}` });
    }
    return { routes, markers };
  }, [v, nodes, options, selected]);

  const review = async (outcome, comment) => {
    setBusy(true);
    setReviewError("");
    try {
      const res = await fetch(`/api/admin/voyages/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, comment }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't save the review");
      setDone(outcome);
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setReviewError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const [dialog, setDialog] = useState(null);
  const [actionError, setActionError] = useState("");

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
      setDialog(null);
      await load();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const reviewReplan = async (outcome, comment) => {
    setBusy(true);
    setReviewError("");
    try {
      const res = await fetch(`/api/admin/voyages/${id}/replan-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, comment }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't save the review");
      setDone(outcome === "Approved" ? "Approved" : "Rejected");
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setReviewError(e.message);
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
  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Link href="/admin/approvals" className="inline-flex items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
          <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to approvals
        </Link>
        <div role="alert" className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </div>
      </div>
    );
  }
  if (!v) return null;

  const rp = v.status === "ReplanProposed" ? [...(v.replans || [])].reverse().find((r) => r.status === "Pending") : null;
  const replanMap = (() => {
    if (!rp || !v.activeRoute?.schedule?.length) return null;
    const s = v.activeRoute.schedule;
    const fromIdx = s.findIndex((x) => x.node === rp.from.code);
    const current = s.filter((x) => x.lat != null).map((x) => [x.lat, x.lng]);
    const kept = s.slice(0, fromIdx + 1).filter((x) => x.lat != null).map((x) => [x.lat, x.lng]);
    const fresh = (rp.selected?.path || []).map((p) => nodes[String(p)]).filter(Boolean).map((n) => [n.lat, n.lng]);
    return {
      routes: [
        { key: "current", coords: current, color: "#dc2626", chosen: false, label: "Current route" },
        { key: "new", coords: [...kept, ...fresh], color: "#16a34a", chosen: true, label: "Proposed route" },
      ],
      markers: s[fromIdx] ? [{ key: "from", lat: s[fromIdx].lat, lng: s[fromIdx].lng, color: "#d97706", size: 8, label: `Replan from ${rp.from.name}` }] : [],
    };
  })();
  

  const pending = v.status === "Submitted";
  const round = v.submissions?.length || 1;
  const ageH = hoursSince(selected?.computedAt);
  const days = daysBetween(v.departureDate, selected?.berthEta);
  const unmitigated = (v.decision?.risksAccepted || []).filter((r) => !r.mitigations?.length).length;

    const warnings = [];
  if (pending && ageH != null && ageH > OLD_HOURS) warnings.push(`Routes were calculated …`);
  if (selected?.meetsDeadline === false) warnings.push("The chosen route reaches the berth after the deadline.");
  if (unmitigated) warnings.push(`${unmitigated} accepted risk(s) have no mitigation.`);
  if (round > 1) warnings.push(`This is round ${round}. It was rejected before; check the history below.`);
  for (const d of data?.disruptions || []) warnings.push(`Affected by disruption: ${d.title} (${d.type}, severity ${d.severity}).`);
  if (rp && new Date(rp.startAt) < new Date()) warnings.push(`The new route starts at ${rp.from.name} on ${fmtDateTime(rp.startAt)}, which has passed. The ship may already be beyond that point.`);   // ← moved here
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/approvals" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
        <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to approvals
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-sea-900">{v.voyageNo}</h1>
            <StatusBadge status={v.status} />
          </div>
          <p className="mt-1 text-base text-slate-600">
            {v.origin?.name || "—"} → {v.destination?.name || "—"} · {v.vessel?.name}
            {v.vessel?.type ? ` (${v.vessel.type})` : ""}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
            <TbClock className="h-4 w-4" aria-hidden="true" />
            Submitted by {v.planner} · {timeAgo(v.submittedAt)}
            {round > 1 ? ` · round ${round}` : ""}
          </p>
        </div>
      </div>

      {done && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-md border-l-4 px-4 py-3 text-sm",
            done === "Approved" ? "border-success bg-success-soft text-success" : "border-danger bg-danger-soft text-danger"
          )}
        >
          {done === "Approved" ? <TbCircleCheck className="h-4 w-4" aria-hidden="true" /> : <TbCircleX className="h-4 w-4" aria-hidden="true" />}
          {done === "Approved" ? "Approved. The Planner has been notified and can start the voyage." : "Rejected. The Planner has been notified with your comment."}
        </div>
      )}

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3">
          {warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-sm text-warning-strong">
              <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {w}
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {rp && (
          <Section title={`Replan request · round ${rp.round}`}>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <p><span className="text-slate-500">Ship at:</span> <span className="font-semibold">{rp.shipAt.name}</span></p>
              <p><span className="text-slate-500">New route from:</span> <span className="font-semibold">{rp.from.name}</span> ({fmtDateTime(rp.startAt)})</p>
              <p className="sm:col-span-2"><span className="text-slate-500">Reason:</span> {rp.reason}</p>
              {rp.disruptions?.length > 0 && <p className="sm:col-span-2 text-danger">Linked disruption: {rp.disruptions.join(", ")}</p>}
            </div>
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2" />
                  <th className="py-2">Current</th>
                  <th className="py-2">Proposed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr><td className="py-2 text-slate-500">Route</td><td>{(v.activeRoute?.labels || []).join(" · ")}{v.activeRoute?.canalsUsed?.length ? ` via ${v.activeRoute.canalsUsed.join(", ")}` : ""}</td><td className="font-semibold">{(rp.selected?.labels || []).join(" · ")}{rp.selected?.canalsUsed?.length ? ` via ${rp.selected.canalsUsed.join(", ")}` : ""}</td></tr>
                <tr><td className="py-2 text-slate-500">At berth</td><td>{fmtDateTime(rp.oldBerthEta)}</td><td className="font-semibold">{fmtDateTime(rp.selected?.berthEta)}</td></tr>
                <tr><td className="py-2 text-slate-500">Cost</td><td>{usdShort(rp.oldCostUsd)} (whole voyage)</td><td className="font-semibold">{usdShort(rp.selected?.totalCostUsd)} (from {rp.from.name})</td></tr>
              </tbody>
            </table>
            {replanMap && (
              <div className="mt-4">
                <ReviewMap routes={replanMap.routes} markers={replanMap.markers} />
                <p className="mt-2 text-xs text-slate-500">Red dashed = current route. Green = proposed (same up to {rp.from.name}, then new).</p>
              </div>
            )}
          </Section>
        )}
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Voyage facts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Departure", fmtDay(v.departureDate)],
              ["Deadline", v.deadline ? fmtDay(v.deadline) : "None"],
              ["At berth", fmtDay(selected?.berthEta)],
              ["Days to berth", days != null ? `${days.toFixed(1)} d` : "—"],
              ["Total cost", usdShort(selected?.totalCostUsd)],
              ["CO₂", `${Math.round(selected?.co2Tons || 0).toLocaleString("en-US")} t`],
              ["Cargo", v.cargo?.type ? `${v.cargo.type}${v.cargo.quantityTons ? ` · ${Number(v.cargo.quantityTons).toLocaleString("en-US")} t` : ""}` : "—"],
              ["Priority", v.priority || "—"],
            ].map(([k, val]) => (
              <div key={k} className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <p className="text-xs text-slate-500">{k}</p>
                <p className="text-sm font-semibold text-sea-900">{val}</p>
              </div>
            ))}
          </div>

          <Section title="Route map">
            <ReviewMap routes={map.routes} markers={map.markers} />
            <p className="mt-2 text-xs text-slate-500">Solid line = chosen route. Dashed = alternatives. Dots = flagged points.</p>
          </Section>

          <Section title="Chosen route vs alternatives">
            <RouteCompareTable options={options} selectedId={selected?._id} departureDate={v.departureDate} />
          </Section>

          <Section title="Planner's decision">
            <DecisionView decision={v.decision} missesDeadline={selected?.meetsDeadline === false} />
          </Section>

          <Section title="Points to watch on the chosen route">
            {!selected?.pointsToWatch?.length ? (
              <p className="text-sm text-slate-500">No flagged points.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {selected.pointsToWatch.map((p) => {
                  const [cls, label] = STATUS_BADGE[p.status] || ["bg-slate-100 text-slate-600", p.status];
                  const reasons = (p.reasons || []).map(reasonText).filter(Boolean);
                  return (
                    <li key={`${p.kind}-${p.ref}`} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{label}</span>
                          <span className="text-sm font-medium text-slate-900">{p.name}</span>
                        </div>
                        {reasons.length > 0 && <p className="mt-1 text-sm text-slate-600">{reasons.join(" · ")}</p>}
                      </div>
                      <span className="text-xs text-slate-500">ETA {fmtDateTime(p.eta)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          {v.submissions?.length > 0 && (
            <Section title="Submission history">
              <ol className="flex flex-col gap-3">
                {[...v.submissions].reverse().map((s) => (
                  <li key={s.round} className="rounded-md border border-slate-200 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        Round {s.round} · {(s.routeSnapshot?.labels || []).join(" · ")} · {usdShort(s.routeSnapshot?.totalCostUsd)}
                      </p>
                      {s.review?.outcome ? (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-semibold",
                            s.review.outcome === "Approved" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
                          )}
                        >
                          {s.review.outcome}
                        </span>
                      ) : (
                        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-strong">Pending</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Submitted {fmtDateTime(s.submittedAt)}
                      {s.review?.at ? ` · reviewed by ${s.reviewerName} ${fmtDateTime(s.review.at)}` : ""}
                    </p>
                    {s.review?.comment && <p className="mt-1.5 text-sm text-slate-700">“{s.review.comment}”</p>}
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>

        {/* Side panel */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          {pending ? (
            <ReviewPanel voyageNo={v.voyageNo} onReview={review} busy={busy} error={reviewError} />
          ) : rp ? (
            <ReviewPanel
              voyageNo={v.voyageNo}
              onReview={reviewReplan}
              busy={busy}
              error={reviewError}
              title="Review replan"
              approveText={`Approve the replan for ${v.voyageNo}? The ship switches to the new route from ${rp.from.name}.`}
              rejectText={`Reject the replan for ${v.voyageNo}? The ship keeps its current route.`}
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">Review</h3>
              <div className="mt-3">
                <StatusBadge status={v.status} />
              </div>
              {v.reviewedAt && <p className="mt-3 text-sm text-slate-600">Reviewed {fmtDateTime(v.reviewedAt)}</p>}
              {v.adminComment && <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">“{v.adminComment}”</p>}
              <p className="mt-4 text-xs text-slate-500">Only voyages that are pending approval can be approved or rejected.</p>
              {(v.status === "Approved" || v.status === "Active") && (
                <button
                  type="button"
                  onClick={() => setDialog(v.status === "Approved" ? "start" : "complete")}
                  className="mt-4 w-full cursor-pointer rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50"
                >
                  {v.status === "Approved" ? "Start voyage (on behalf of Planner)" : "Mark completed (on behalf of Planner)"}
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
      <VoyageActionDialog
        mode={dialog}
        voyageNo={v.voyageNo}
        plannedAt={dialog === "start" ? v.departureDate : v.activeRoute?.berthEta || selected?.berthEta}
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