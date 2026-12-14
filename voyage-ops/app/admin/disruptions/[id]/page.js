"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { TbArrowLeft, TbAlertTriangle, TbCircleCheck } from "react-icons/tb";
import { TYPE_META, TypeBadge, SeverityBadge } from "@/components/admin/DisruptionMeta";
import StatusBadge from "@/components/ui/StatusBadge";
import { fmtDay, fmtDateTime } from "@/lib/format";

const ReviewMap = dynamic(() => import("@/components/admin/ReviewMap"), {
  ssr: false,
  loading: () => <div className="h-96 animate-pulse rounded-xl bg-sea-50" />,
});

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-200 px-6 py-4 text-lg font-semibold text-slate-900">{title}</h2>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

function DisruptionDetailInner() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/disruptions/${id}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load the disruption");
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

  const resolve = async () => {
    if (!window.confirm("Resolve this disruption? Closed points reopen and affected Planners are told.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/disruptions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve", note }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't resolve it");
      setNotice("Resolved. New plans can use this area again, and affected Planners have been told.");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <div className="h-96 animate-pulse rounded-xl bg-white" />;
  const d = data?.disruption;
  if (!d) {
    return (
      <div className="flex flex-col gap-4">
        <Link href="/admin/disruptions" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
          <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> Disruptions
        </Link>
        <div className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">{error || "Not found"}</div>
      </div>
    );
  }

  const meta = TYPE_META[d.type] || TYPE_META.Advisory;
  const ring = d.area?.coordinates?.[0] || [];
  const polygons = ring.length ? [{ key: "area", coords: ring.map(([lng, lat]) => [lat, lng]), color: meta.color, label: d.title }] : [];
  const markers = (data.markers || []).map((m) => ({ ...m, color: "#b91c1c", size: 8 }));
  const active = d.status === "Active";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/disruptions" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
        <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> Disruptions
      </Link>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={d.type} />
          <SeverityBadge value={d.severity} />
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>{d.status}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-sea-900">{d.title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Created by {d.createdByName} · {fmtDateTime(d.createdAt)} · since {fmtDay(d.validFrom)}
          {d.validTo ? ` · until ${fmtDay(d.validTo)}` : ""}
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <TbCircleCheck className="h-4 w-4" aria-hidden="true" /> {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {(polygons.length > 0 || markers.length > 0) && (
            <Section title="Where">
              <ReviewMap routes={[]} markers={markers} polygons={polygons} />
              {d.targets?.length > 0 && <p className="mt-2 text-sm text-slate-600">Closed: {d.targets.map((t) => t.name).join(", ")}</p>}
            </Section>
          )}

          <Section title={`Affected voyages (${d.affected?.length || 0})`}>
            {!d.affected?.length ? (
              <p className="text-sm text-slate-500">No voyages were on an affected route when this was created.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.affected.map((a) => (
                  <li key={String(a.voyage)} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-sea-900">{a.voyageNo}</p>
                      <p className="text-sm text-slate-600">{a.reason}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={a.statusNow} />
                      <Link href={`/admin/voyages/${a.voyage}`} className="text-sm font-semibold text-sea-600 hover:underline">
                        Open
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <Section title="Details">
            <p className="text-sm text-slate-700">{d.message || <span className="text-slate-400">No message</span>}</p>
            <p className="mt-3 text-xs text-slate-500">{meta.hint}</p>
          </Section>

          {active ? (
            <Section title="Resolve">
              <p className="text-sm text-slate-600">Reopens closed points and removes the risk area from new plans. Affected Planners are told.</p>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Optional note, e.g. Canal reopened at 06:00 UTC"
                className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
              />
              <button
                type="button"
                onClick={resolve}
                disabled={busy}
                className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-success px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
                Resolve disruption
              </button>
            </Section>
          ) : (
            <Section title="Resolved">
              <p className="text-sm text-slate-700">
                {fmtDateTime(d.resolvedAt)} by {d.resolvedByName}
              </p>
              {d.resolveNote && <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">“{d.resolveNote}”</p>}
            </Section>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function DisruptionDetailPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <DisruptionDetailInner />
    </Suspense>
  );
}