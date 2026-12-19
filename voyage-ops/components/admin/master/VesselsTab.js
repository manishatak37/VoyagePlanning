"use client";
import { useState } from "react";
import { TbPlus, TbSearch } from "react-icons/tb";
import { cn, usdShort } from "@/lib/format";
import { Field, Modal, Pill, inputCls, useList, saveJson } from "./ui";

const EMPTY = { name: "", imo: "", type: "", dwt: "", draftM: "", maxSafeWaveM: "", speedKnots: "", fuelPerDayTons: "", dailyCostUsd: "", status: "", isActive: true };

function VesselDialog({ vessel, meta, onClose, onSaved }) {
  const isNew = !vessel;
  const [f, setF] = useState(
    isNew
      ? { ...EMPTY, type: meta.types[0] || "", status: meta.statuses.includes("Available") ? "Available" : meta.statuses[0] || "", dailyCostUsd: meta.dailyCostByType[meta.types[0]] ?? "" }
      : { ...EMPTY, ...vessel, imo: String(vessel.imo ?? ""), isActive: vessel.isActive !== false }
  );
  const [fields, setFields] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [costTouched, setCostTouched] = useState(!isNew);

  const set = (k, v) => {
    setF((x) => {
      const next = { ...x, [k]: v };
      if (k === "type" && !costTouched && meta.dailyCostByType[v] != null) next.dailyCostUsd = meta.dailyCostByType[v];
      return next;
    });
    setFields((e) => ({ ...e, [k]: "" }));
    if (k === "dailyCostUsd") setCostTouched(true);
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await saveJson(isNew ? "/api/admin/vessels" : `/api/admin/vessels/${vessel._id}`, isNew ? "POST" : "PATCH", f);
      onSaved(`${f.name} ${isNew ? "added" : "saved"}.`);
    } catch (e) {
      setFields(e.fields || {});
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const numField = (k, label, hint) => (
    <Field label={label} error={fields[k]} hint={hint}>
      <input type="number" step="any" value={f[k]} onChange={(e) => set(k, e.target.value)} className={inputCls(fields[k])} />
    </Field>
  );

  return (
    <Modal title={isNew ? "Add vessel" : `Edit ${vessel.name}`} onClose={onClose} onSave={save} busy={busy} error={error} saveText={isNew ? "Add vessel" : "Save"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={fields.name}>
          <input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls(fields.name)} />
        </Field>
        <Field label="IMO number" error={fields.imo} hint="7 digits">
          <input value={f.imo} onChange={(e) => set("imo", e.target.value.replace(/\D/g, "").slice(0, 7))} className={inputCls(fields.imo)} />
        </Field>
        <Field label="Type" error={fields.type}>
          <select value={f.type} onChange={(e) => set("type", e.target.value)} className={cn(inputCls(fields.type), "cursor-pointer")}>
            {meta.types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Status" error={fields.status} hint="Only 'Available' vessels can be planned">
          <select value={f.status} onChange={(e) => set("status", e.target.value)} className={cn(inputCls(fields.status), "cursor-pointer")}>
            {meta.statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        {numField("dwt", "Deadweight (DWT, t)")}
        {numField("draftM", "Draft (m)", "Checked against canal max draft")}
        {numField("speedKnots", "Service speed (knots)")}
        {numField("fuelPerDayTons", "Fuel per day (t)")}
        {numField("maxSafeWaveM", "Max safe wave height (m)", "Waves above this = No-go")}
        {numField("dailyCostUsd", "Daily running cost (USD)", "Auto-filled from type; you can change it")}
      </div>
      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 accent-sea-500" />
        Active (untick to retire the vessel; old voyages keep it)
      </label>
    </Modal>
  );
}

export default function VesselsTab({ onNotice }) {
  const { data, error, loading, load } = useList("/api/admin/vessels");
  const [dialog, setDialog] = useState(null);
  const [q, setQ] = useState("");
  const vessels = (data?.vessels || []).filter((v) => !q.trim() || `${v.name} ${v.imo} ${v.type}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative sm:w-80">
          <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, IMO, type…" className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20" />
        </label>
        <button type="button" onClick={() => setDialog("new")} disabled={!data} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
          <TbPlus className="h-4 w-4" aria-hidden="true" /> Add vessel
        </button>
      </div>
      {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

      {loading && !data ? (
        <div className="h-48 animate-pulse rounded-xl bg-white" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-sea-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                {["Name", "IMO", "Type", "DWT", "Draft", "Speed", "Fuel/day", "Daily cost", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vessels.map((v) => (
                <tr key={v._id} className={cn(v.isActive === false && "text-slate-400")}>
                  <td className="px-4 py-3 font-medium text-slate-900">{v.name}</td>
                  <td className="px-4 py-3">{v.imo}</td>
                  <td className="px-4 py-3">{v.type}</td>
                  <td className="px-4 py-3">{Number(v.dwt || 0).toLocaleString("en-US")} t</td>
                  <td className="px-4 py-3">{v.draftM} m</td>
                  <td className="px-4 py-3">{v.speedKnots} kn</td>
                  <td className="px-4 py-3">{v.fuelPerDayTons} t</td>
                  <td className="px-4 py-3">{usdShort(v.dailyCostUsd)}</td>
                  <td className="px-4 py-3">
                    {v.isActive === false ? <Pill ok={false}>Inactive</Pill> : <Pill ok={v.status === "Available"}>{v.status}</Pill>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setDialog(v)} className="cursor-pointer font-semibold text-sea-600 hover:underline">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && data && (
        <VesselDialog
          vessel={dialog === "new" ? null : dialog}
          meta={data.meta}
          onClose={() => setDialog(null)}
          onSaved={(msg) => {
            setDialog(null);
            onNotice(msg);
            load();
          }}
        />
      )}
    </div>
  );
}