"use client";
import { useMemo, useState } from "react";
import { TbPlus, TbSearch } from "react-icons/tb";
import { cn, usdShort } from "@/lib/format";
import { Field, Modal, Pill, inputCls, useList, saveJson } from "./ui";

const R_NM = 3440.065;
const rad = (d) => (d * Math.PI) / 180;
const nmBetween = (a, b) =>
  Math.round(2 * R_NM * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2)));

const EMPTY = { from: "", to: "", type: "sea", name: "", distanceNm: "", transitHours: "", avgQueueHours: "", tollUsd: "", maxDraftM: "", bidirectional: true, active: true, blockedReason: "" };

function LaneDialog({ lane, types, nodes, byCode, onClose, onSaved }) {
  const isNew = !lane;
  const [f, setF] = useState(isNew ? EMPTY : { ...EMPTY, ...lane, active: lane.active !== false, bidirectional: lane.bidirectional !== false });
  const [fields, setFields] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const special = f.type === "canal" || f.type === "strait";

  const set = (k, v) => {
    setF((x) => {
      const next = { ...x, [k]: v };
      // Auto-fill the distance when both ends are picked (new lanes)
      if (isNew && (k === "from" || k === "to")) {
        const a = byCode[next.from];
        const b = byCode[next.to];
        if (a && b && next.from !== next.to) next.distanceNm = nmBetween(a, b);
      }
      return next;
    });
    setFields((e) => ({ ...e, [k]: "" }));
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await saveJson(isNew ? "/api/admin/edges" : `/api/admin/edges/${lane._id}`, isNew ? "POST" : "PATCH", f);
      const name = f.name || `${byCode[f.from]?.name || f.from} – ${byCode[f.to]?.name || f.to}`;
      onSaved(`${name} ${isNew ? "added" : "saved"}.`);
    } catch (e) {
      setFields(e.fields || {});
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const nodeSelect = (k, label) => (
    <Field label={label} error={fields[k]}>
      <select value={f[k]} onChange={(e) => set(k, e.target.value)} disabled={!isNew} className={cn(inputCls(fields[k]), "cursor-pointer")}>
        <option value="">Choose a point…</option>
        {nodes.map((n) => (
          <option key={n.code} value={n.code}>
            {n.name} ({n.code})
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <Modal title={isNew ? "Add lane" : "Edit lane"} onClose={onClose} onSave={save} busy={busy} error={error} saveText={isNew ? "Add lane" : "Save"}>
      <div className="grid gap-4 sm:grid-cols-2">
        {nodeSelect("from", "From")}
        {nodeSelect("to", "To")}
        <Field label="Type" error={fields.type}>
          <select value={f.type} onChange={(e) => set("type", e.target.value)} className={cn(inputCls(fields.type), "cursor-pointer")}>
            {types.map((t) => (
              <option key={t} value={t} className="capitalize">
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Name (optional)" hint={special ? "e.g. Suez Canal" : ""}>
          <input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls()} />
        </Field>
        <Field label="Distance (nm)" error={fields.distanceNm} hint="Auto-filled as a straight line; adjust if the real lane is longer">
          <input type="number" value={f.distanceNm} onChange={(e) => set("distanceNm", e.target.value)} className={inputCls(fields.distanceNm)} />
        </Field>

        {special && (
          <>
            <Field label="Transit time (hours)" error={fields.transitHours}>
              <input type="number" step="any" value={f.transitHours ?? ""} onChange={(e) => set("transitHours", e.target.value)} className={inputCls(fields.transitHours)} />
            </Field>
            <Field label="Average queue (hours)" error={fields.avgQueueHours}>
              <input type="number" step="any" value={f.avgQueueHours ?? ""} onChange={(e) => set("avgQueueHours", e.target.value)} className={inputCls(fields.avgQueueHours)} />
            </Field>
            <Field label="Toll (USD)" error={fields.tollUsd}>
              <input type="number" value={f.tollUsd ?? ""} onChange={(e) => set("tollUsd", e.target.value)} className={inputCls(fields.tollUsd)} />
            </Field>
            <Field label="Max draft (m)" error={fields.maxDraftM} hint="Deeper ships can't use it">
              <input type="number" step="any" value={f.maxDraftM ?? ""} onChange={(e) => set("maxDraftM", e.target.value)} className={inputCls(fields.maxDraftM)} />
            </Field>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.bidirectional} onChange={(e) => set("bidirectional", e.target.checked)} className="h-4 w-4 accent-sea-500" />
          Two-way (ships can sail both directions)
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-sea-500" />
          Active (untick to close the lane)
        </label>
        {!f.active && (
          <Field label="Reason closed">
            <input value={f.blockedReason} onChange={(e) => set("blockedReason", e.target.value)} className={inputCls()} />
          </Field>
        )}
      </div>
    </Modal>
  );
}

export default function LanesTab({ onNotice }) {
  const edges = useList("/api/admin/edges");
  const nodesList = useList("/api/admin/nodes");
  const [dialog, setDialog] = useState(null);
  const [q, setQ] = useState("");

  const nodes = nodesList.data?.nodes || [];
  const byCode = useMemo(() => Object.fromEntries(nodes.map((n) => [n.code, n])), [nodes]);
  const types = edges.data?.meta?.types || ["sea", "canal", "strait"];
  const nameOf = (c) => byCode[c]?.name || c;

  const shown = (edges.data?.edges || []).filter(
    (e) => !q.trim() || `${e.from} ${e.to} ${nameOf(e.from)} ${nameOf(e.to)} ${e.name || ""} ${e.type}`.toLowerCase().includes(q.trim().toLowerCase())
  );
  const ready = edges.data && nodesList.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative sm:w-80">
          <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search point, canal, type…" className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20" />
        </label>
        <button type="button" onClick={() => setDialog("new")} disabled={!ready} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
          <TbPlus className="h-4 w-4" aria-hidden="true" /> Add lane
        </button>
      </div>
      {(edges.error || nodesList.error) && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{edges.error || nodesList.error}</p>}

      {!ready ? (
        <div className="h-48 animate-pulse rounded-xl bg-white" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-sea-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                {["From → To", "Type", "Name", "Distance", "Transit / Toll", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((e) => (
                <tr key={e._id}>
                  <td className="px-4 py-3 text-slate-900">
                    {nameOf(e.from)} {e.bidirectional === false ? "→" : "↔"} {nameOf(e.to)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold capitalize",
                        e.type === "canal" ? "bg-warning-soft text-warning-strong" : e.type === "strait" ? "bg-sea-100 text-sea-700" : "bg-slate-100 text-slate-600"
                      )}
                    >
                      {e.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">{e.name || "—"}</td>
                  <td className="px-4 py-3">{Number(e.distanceNm || 0).toLocaleString("en-US")} nm</td>
                  <td className="px-4 py-3">{e.type === "sea" ? "—" : `${e.transitHours ?? "—"} h · ${usdShort(e.tollUsd)}`}</td>
                  <td className="px-4 py-3">
                    <Pill ok={e.active}>{e.active ? "Active" : "Closed"}</Pill>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setDialog(e)} className="cursor-pointer font-semibold text-sea-600 hover:underline">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && ready && (
        <LaneDialog
          lane={dialog === "new" ? null : dialog}
          types={types}
          nodes={nodes}
          byCode={byCode}
          onClose={() => setDialog(null)}
          onSaved={(msg) => {
            setDialog(null);
            onNotice(msg);
            edges.load();
            nodesList.load();
          }}
        />
      )}
    </div>
  );
}