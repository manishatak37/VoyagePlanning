"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { TbArrowLeft, TbAlertTriangle, TbRoute, TbSend, TbClock } from "react-icons/tb";
import { cn, fmtDateTime, usdShort } from "@/lib/format";

const CHIP = { Fastest: "bg-sea-100 text-sea-700", Safest: "bg-success-soft text-success", Cheapest: "bg-warning-soft text-warning-strong" };
const keyOf = (o) => o.path.join(">");
const dayDiff = (a, b) => (new Date(a).getTime() - new Date(b).getTime()) / 86400000;

function ReplanInner() {
  const { id } = useParams();
  const router = useRouter();
  const [ctx, setCtx] = useState(null);
  const [error, setError] = useState("");
  const [shipIdx, setShipIdx] = useState(0);
  const [fromIdx, setFromIdx] = useState(0);
  const [result, setResult] = useState(null);
  const [picked, setPicked] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    fetch(`/api/voyages/${id}/replan`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Couldn't load the voyage");
        setCtx(d);
        setShipIdx(d.defaultShipIdx);
        setFromIdx(d.defaultShipIdx);
        if (d.disruptions?.length) setReason(`Affected by ${d.disruptions.map((x) => x.title).join(", ")}. Rerouting to avoid it.`);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  const stops = ctx?.stops || [];
  const last = stops.length - 1;

  // Any change to the points → old results no longer valid
  useEffect(() => {
    setResult(null);
    setPicked(null);
  }, [shipIdx, fromIdx]);

  const startPreview = useMemo(() => {
    if (!stops.length) return null;
    const gap = new Date(stops[fromIdx]?.eta) - new Date(stops[shipIdx]?.eta);
    return new Date(Date.now() + Math.max(0, gap || 0));
  }, [stops, shipIdx, fromIdx]);

  const findRoutes = async () => {
    setBusy("find");
    setError("");
    try {
      const res = await fetch(`/api/voyages/${id}/replan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shipAt: stops[shipIdx].code, from: stops[fromIdx].code }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't find routes");
      setResult(d);
      setPicked(keyOf(d.options.find((o) => o.recommended) || d.options[0]));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    const opt = result?.options.find((o) => keyOf(o) === picked);
    if (!opt) return;
    if (!window.confirm("Submit this replan for Admin approval? The ship keeps its current route until it's approved.")) return;
    setBusy("submit");
    setError("");
    try {
      const res = await fetch(`/api/voyages/${id}/replan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shipAt: stops[shipIdx].code, from: stops[fromIdx].code, path: opt.path, labels: opt.labels, reason }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't submit");
      router.push(`/planner/voyages/${id}`);
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  };

  if (!ctx && !error) return <div className="h-96 animate-pulse rounded-xl bg-white" />;

  const back = (
    <Link href={`/planner/voyages/${id}`} className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-sea-600 hover:underline">
      <TbArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to voyage
    </Link>
  );

  if (ctx && (ctx.pending || ctx.voyage.status !== "Active")) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <div className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
          {ctx.pending ? "A replan is already waiting for Admin approval." : "Only voyages in transit can be replanned."}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {back}
      <div>
        <h1 className="text-2xl font-bold text-sea-900">Replan {ctx?.voyage.voyageNo}</h1>
        <p className="mt-1 text-base text-slate-500">
          Find a new route to {ctx?.voyage.destination}. The ship keeps its current route until the Admin approves.
        </p>
      </div>

      {ctx?.disruptions?.length > 0 && (
        <div className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          {ctx.disruptions.map((d) => (
            <p key={d._id} className="flex items-start gap-2">
              <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold">{d.title}</span> ({d.type}){d.message ? ` · ${d.message}` : ""}
              </span>
            </p>
          ))}
        </div>
      )}

      {/* ① Position */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">① Where is the ship?</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Ship is now at</span>
            <select
              value={shipIdx}
              onChange={(e) => {
                const i = Number(e.target.value);
                setShipIdx(i);
                if (fromIdx < i) setFromIdx(i);
              }}
              disabled={!!busy}
              className="mt-1.5 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
            >
              {stops.slice(0, last).map((s, i) => (
                <option key={`${s.code}-${i}`} value={i}>
                  {s.name} (planned {fmtDateTime(s.eta)})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Replan from</span>
            <select
              value={fromIdx}
              onChange={(e) => setFromIdx(Number(e.target.value))}
              disabled={!!busy}
              className="mt-1.5 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
            >
              {stops.map((s, i) =>
                i >= shipIdx && i < last ? (
                  <option key={`${s.code}-${i}`} value={i} disabled={s.closed}>
                    {s.name}
                    {s.closed ? " (closed)" : i === shipIdx ? " (where the ship is)" : ""}
                  </option>
                ) : null
              )}
            </select>
          </label>
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <TbClock className="h-4 w-4" aria-hidden="true" />
          New route starts at <span className="font-semibold">{stops[fromIdx]?.name}</span> around{" "}
          <span className="font-semibold">{fmtDateTime(startPreview)}</span>
          {fromIdx > shipIdx ? " (now + planned sailing time to it)" : " (now)"}
        </p>
        <button
          type="button"
          onClick={findRoutes}
          disabled={!!busy || stops[fromIdx]?.closed}
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === "find" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <TbRoute className="h-4 w-4" aria-hidden="true" />}
          {busy === "find" ? "Finding routes… (up to a minute)" : result ? "Find again" : "Find new routes"}
        </button>
      </section>

      {/* ② Pick */}
      {result && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">② Pick a route</h2>
          <p className="mt-1 text-sm text-slate-500">
            Current plan: {(ctx.voyage.oldLabels || []).join(" · ")}, at berth {fmtDateTime(ctx.voyage.oldBerthEta)}
          </p>
          {result.warnings?.length > 0 && <p className="mt-2 text-sm text-warning-strong">{result.warnings.join(" ")}</p>}
          <div className="mt-4 flex flex-col gap-3">
            {result.options.map((o) => {
              const k = keyOf(o);
              const late = dayDiff(o.berthEta, ctx.voyage.oldBerthEta);
              return (
                <label
                  key={k}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors",
                    picked === k ? "border-sea-500 bg-sea-50 ring-2 ring-sea-500/20" : "border-slate-200 hover:border-sea-200"
                  )}
                >
                  <input type="radio" name="route" checked={picked === k} onChange={() => setPicked(k)} className="mt-1 h-4 w-4 accent-sea-500" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {o.labels.map((l) => (
                        <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[l] || "bg-slate-100 text-slate-600")}>
                          {l}
                        </span>
                      ))}
                      {o.recommended && <span className="rounded-full bg-sea-500 px-2 py-0.5 text-xs font-semibold text-white">Recommended</span>}
                      <span className="text-sm text-slate-600">{o.canalsUsed?.length ? `via ${o.canalsUsed.join(", ")}` : "no canals"}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                      <p>
                        <span className="block text-xs text-slate-500">At berth</span>
                        <span className="font-semibold text-slate-900">{fmtDateTime(o.berthEta)}</span>
                        <span className={cn("block text-xs", late > 0.5 ? "text-danger" : "text-success")}>
                          {Math.abs(late) < 0.5 ? "same as plan" : `${Math.abs(late).toFixed(1)} d ${late > 0 ? "later" : "earlier"} than plan`}
                        </span>
                      </p>
                      <p>
                        <span className="block text-xs text-slate-500">From here</span>
                        <span className="font-semibold text-slate-900">{Math.round(o.distanceNm || 0).toLocaleString("en-US")} nm</span>
                      </p>
                      <p>
                        <span className="block text-xs text-slate-500">Cost from here</span>
                        <span className="font-semibold text-slate-900">{usdShort(o.totalCostUsd)}</span>
                      </p>
                      <p>
                        <span className="block text-xs text-slate-500">Flags</span>
                        <span className="text-slate-900">
                          {o.flags?.avoid ? `${o.flags.avoid} Avoid ` : ""}
                          {o.flags?.caution ? `${o.flags.caution} Caution` : ""}
                          {!o.flags?.avoid && !o.flags?.caution ? "Clear" : ""}
                        </span>
                      </p>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* ③ Reason + submit */}
      {result && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">③ Why this change?</h2>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
            placeholder="Suez Canal closed. Rerouting via the Cape of Good Hope."
            className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
          />
          <p className={cn("mt-1 text-xs", reason.trim().length < 10 ? "text-slate-400" : "text-success")}>At least 10 characters</p>
          <button
            type="button"
            onClick={submit}
            disabled={!!busy || !picked || reason.trim().length < 10}
            className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === "submit" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <TbSend className="h-4 w-4" aria-hidden="true" />}
            Submit for approval
          </button>
        </section>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}
    </div>
  );
}

export default function ReplanPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <ReplanInner />
    </Suspense>
  );
}