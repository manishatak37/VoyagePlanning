"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { TbPlus, TbRefresh, TbAlertTriangle, TbX, TbSearch, TbCircleCheck, TbEye, TbInbox } from "react-icons/tb";
import { TYPE_META, TypeBadge, SeverityBadge } from "@/components/admin/DisruptionMeta";
import StatusBadge from "@/components/ui/StatusBadge";
import { cn, fmtDay, timeAgo } from "@/lib/format";

const AreaPicker = dynamic(() => import("@/components/admin/AreaPicker"), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-lg bg-sea-50" />,
});

const TYPES = ["Storm", "Conflict", "Piracy", "Closure", "Advisory"];
const EMPTY = { type: "Storm", title: "", severity: 7, validTo: "", message: "", area: null, targets: [] };
const STATUS_WORD = { Active: "in transit", ReplanProposed: "replan pending", Approved: "approved", Submitted: "pending approval" };

const inputCls = (err) =>
  cn(
    "w-full rounded-md border bg-white px-3 py-2.5 text-sm outline-none focus:ring-4",
    err ? "border-danger focus:ring-danger/20" : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20"
  );
const targetKey = (t) => (t.kind === "node" ? `node:${t.code}` : `edge:${t.from}>${t.to}`);

/* ---------- New disruption form ---------- */
function NewDisruptionForm({ onCancel, onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [fields, setFields] = useState({});
  const [options, setOptions] = useState(null);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/disruptions/options")
      .then((r) => r.json())
      .then(setOptions)
      .catch(() => setError("Couldn't load canals and points"));
  }, []);

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFields((e) => ({ ...e, [k]: "" }));
    setPreview(null);
  };

  const toggleTarget = (t) => {
    const k = targetKey(t);
    set("targets", form.targets.some((x) => targetKey(x) === k) ? form.targets.filter((x) => targetKey(x) !== k) : [...form.targets, t]);
  };

  const meta = TYPE_META[form.type];
  const needsArea = form.type !== "Closure";

  const send = async (isPreview) => {
    setBusy(isPreview ? "preview" : "create");
    setError("");
    try {
      const res = await fetch(`/api/admin/disruptions${isPreview ? "?preview=true" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, validTo: form.validTo ? `${form.validTo}T23:59:59Z` : null }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFields(d.fields || {});
        throw new Error(d.error || "Something went wrong");
      }
      if (isPreview) setPreview(d.affected || []);
      else onCreated(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const q = search.trim().toLowerCase();
  const filt = (list) => (list || []).filter((x) => !q || x.name.toLowerCase().includes(q));
  const groups = options
    ? [
        ["Canals & straits", filt(options.closable.lanes).map((l) => ({ kind: "edge", from: l.from, to: l.to, name: l.name, closed: !l.active }))],
        ["Chokepoints", filt(options.closable.chokepoints).map((p) => ({ kind: "node", code: p.code, name: p.name, closed: p.status === "closed" }))],
        ["Ports", filt(options.closable.ports).map((p) => ({ kind: "node", code: p.code, name: p.name, closed: p.status === "closed" }))],
      ]
    : [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <h2 className="text-lg font-semibold text-slate-900">New disruption</h2>
        <button type="button" onClick={onCancel} className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
          <TbX className="h-5 w-5" />
        </button>
      </div>

      <div className="grid gap-6 px-6 py-5 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {/* Type */}
          <div>
            <p className="text-sm font-medium text-slate-700">Type</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => set("type", t)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
                    form.type === t ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-sea-50"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{meta.hint}</p>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Title</span>
            <input
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={120}
              placeholder={form.type === "Closure" ? "Suez Canal blocked" : "Cyclone in the Arabian Sea"}
              className={cn("mt-1.5", inputCls(fields.title))}
            />
            {fields.title && <span className="mt-1 block text-xs text-danger">{fields.title}</span>}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Severity: {form.severity}</span>
              <input
                type="range"
                min={1}
                max={10}
                value={form.severity}
                onChange={(e) => set("severity", Number(e.target.value))}
                className="mt-3 w-full cursor-pointer accent-sea-500"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Until (optional)</span>
              <input type="date" value={form.validTo} onChange={(e) => set("validTo", e.target.value)} className={cn("mt-1.5", inputCls(fields.validTo))} />
              {fields.validTo && <span className="mt-1 block text-xs text-danger">{fields.validTo}</span>}
            </label>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Message to Planners</span>
            <textarea
              rows={3}
              value={form.message}
              onChange={(e) => set("message", e.target.value)}
              maxLength={1000}
              placeholder="Grounded vessel, canal closed for at least 5 days."
              className={cn("mt-1.5", inputCls())}
            />
          </label>
        </div>

        {/* Where */}
        <div>
          <p className="text-sm font-medium text-slate-700">{needsArea ? "Area" : "What is closed"}</p>
          {needsArea ? (
            <div className="mt-1.5">
              <AreaPicker value={form.area} onChange={(v) => set("area", v)} points={options?.points || []} color={meta.color} />
              {fields.area && <p className="mt-1 text-xs text-danger">{fields.area}</p>}
            </div>
          ) : (
            <div className="mt-1.5 rounded-lg border border-slate-200">
              <label className="relative block border-b border-slate-200">
                <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-full rounded-t-lg py-2.5 pl-9 pr-3 text-sm outline-none" />
              </label>
              <div className="max-h-72 overflow-y-auto p-2">
                {!options ? (
                  <p className="p-2 text-sm text-slate-500">Loading…</p>
                ) : (
                  groups.map(([label, items]) =>
                    items.length ? (
                      <div key={label} className="mb-2">
                        <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                        {items.map((t) => {
                          const checked = form.targets.some((x) => targetKey(x) === targetKey(t));
                          return (
                            <label key={targetKey(t)} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sea-50">
                              <input type="checkbox" checked={checked} onChange={() => toggleTarget(t)} className="h-4 w-4 accent-sea-500" />
                              <span className="text-slate-800">{t.name}</span>
                              {t.closed && <span className="ml-auto text-xs text-danger">already closed</span>}
                            </label>
                          );
                        })}
                      </div>
                    ) : null
                  )
                )}
              </div>
            </div>
          )}
          {!needsArea && fields.targets && <p className="mt-1 text-xs text-danger">{fields.targets}</p>}
          {!needsArea && form.targets.length > 0 && <p className="mt-2 text-xs text-slate-500">Selected: {form.targets.map((t) => t.name).join(", ")}</p>}
        </div>
      </div>

      {/* Preview */}
      {preview && (
        <div className="mx-6 mb-4 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3">
          <p className="text-sm font-semibold text-warning-strong">
            {preview.length ? `This will affect ${preview.length} voyage${preview.length === 1 ? "" : "s"}:` : "No current voyages are affected."}
          </p>
          {preview.length > 0 && (
            <ul className="mt-1.5 flex flex-col gap-1">
              {preview.map((a) => (
                <li key={a.voyage} className="text-sm text-slate-700">
                  <span className="font-semibold">{a.voyageNo}</span> ({STATUS_WORD[a.status] || a.status}): {a.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="mx-6 mb-4 flex items-start gap-2 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4">
        <button type="button" onClick={onCancel} className="cursor-pointer rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => send(true)}
          disabled={!!busy}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50 disabled:opacity-60"
        >
          {busy === "preview" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <TbEye className="h-4 w-4" aria-hidden="true" />}
          Check affected voyages
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm(`Create "${form.title || "this disruption"}"? Affected Planners will be alerted.`)) send(false);
          }}
          disabled={!!busy}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {busy === "create" && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
          Create disruption
        </button>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */
export default function DisruptionsPage() {
  const [tab, setTab] = useState("Active");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ Active: 0, Resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (t) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/disruptions?status=${t}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load disruptions");
      setRows(d.rows || []);
      setCounts(d.counts || { Active: 0, Resolved: 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  const onCreated = (d) => {
    setShowForm(false);
    setNotice(`"${d.disruption.title}" created. ${d.affected.length} voyage${d.affected.length === 1 ? "" : "s"} affected; their Planners have been alerted.`);
    setTab("Active");
    load("Active");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">Disruptions</h1>
          <p className="mt-1 text-base text-slate-500">Storms, closures and risk areas. New plans avoid them, and affected voyages are alerted.</p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={() => {
              setShowForm(true);
              setNotice("");
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600"
          >
            <TbPlus className="h-4 w-4" aria-hidden="true" /> New disruption
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
        </div>
      )}

      {showForm && <NewDisruptionForm onCancel={() => setShowForm(false)} onCreated={onCreated} />}

      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1">
          {["Active", "Resolved"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                tab === t ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-sea-50"
              )}
            >
              {t}
              <span className={cn("rounded-full px-1.5 text-xs", tab === t ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{counts[t] || 0}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => load(tab)} title="Refresh" className="cursor-pointer rounded-md border border-slate-300 bg-white p-2.5 text-slate-600 hover:bg-sea-50">
          <TbRefresh className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" />
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      {loading && !rows.length ? (
        <div className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
            <TbInbox className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">{tab === "Active" ? "No active disruptions" : "Nothing resolved yet"}</h2>
          <p className="mt-1 text-sm text-slate-500">{tab === "Active" ? "All routes are running normally." : "Resolved disruptions will appear here."}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((d) => (
            <div key={d._id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <TypeBadge type={d.type} />
                  <SeverityBadge value={d.severity} />
                  <p className="text-base font-semibold text-sea-900">{d.title}</p>
                </div>
                {d.targets?.length > 0 && <p className="mt-1 text-sm text-slate-600">Closed: {d.targets.join(", ")}</p>}
                <p className="mt-1 text-sm text-slate-500">
                  Since {fmtDay(d.validFrom)}
                  {d.validTo ? ` · until ${fmtDay(d.validTo)}` : ""}
                  {d.resolvedAt ? ` · resolved ${timeAgo(d.resolvedAt)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900">
                    {d.affectedCount} voyage{d.affectedCount === 1 ? "" : "s"} affected
                  </p>
                  <div className="mt-1 flex flex-wrap justify-end gap-1">
                    {Object.entries(d.affectedByStatus || {}).map(([s, n]) => (
                      <span key={s} className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <StatusBadge status={s} /> ×{n}
                      </span>
                    ))}
                  </div>
                </div>
                <Link href={`/admin/disruptions/${d._id}`} className="rounded-md border border-sea-200 bg-white px-4 py-2 text-sm font-semibold text-sea-700 hover:bg-sea-50">
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}