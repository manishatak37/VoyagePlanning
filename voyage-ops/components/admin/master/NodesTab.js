"use client";
import { useEffect, useMemo, useState } from "react";
import { TbPlus, TbSearch } from "react-icons/tb";
import { cn } from "@/lib/format";
import { Field, Modal, Pill, inputCls, useList, saveJson } from "./ui";

const R_NM = 3440.065;
const rad = (d) => (d * Math.PI) / 180;
const nmBetween = (a, b) =>
  Math.round(2 * R_NM * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2)));

const EMPTY = { code: "", name: "", type: "port", region: "", lat: "", lng: "", status: "open", closedReason: "", country: "", unlocode: "", portCostUsd: "", avgWaitHours: "" };

function NodeDialog({ node, types, allNodes, onClose, onSaved }) {
  const isNew = !node;
  const [f, setF] = useState(
    isNew
      ? EMPTY
      : { ...EMPTY, ...node, country: node.port?.country || "", unlocode: node.port?.unlocode || "", portCostUsd: node.port?.portCostUsd ?? "", avgWaitHours: node.port?.avgWaitHours ?? "" }
  );
  const [connect, setConnect] = useState([]);
  const [fields, setFields] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    setFields((e) => ({ ...e, [k]: "" }));
  };

  // 6 nearest existing points (for "Connect to")
  const nearest = useMemo(() => {
    const lat = Number(f.lat);
    const lng = Number(f.lng);
    if (!isNew || f.lat === "" || f.lng === "" || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return allNodes
      .filter((n) => Number.isFinite(n.lat))
      .map((n) => ({ ...n, nm: nmBetween({ lat, lng }, n) }))
      .sort((a, b) => a.nm - b.nm)
      .slice(0, 6);
  }, [isNew, f.lat, f.lng, allNodes]);

  // Suggest: tick the 2 nearest whenever the coordinates change
  const nearestKey = nearest.map((n) => n.code).join(",");
  useEffect(() => {
    setConnect(nearest.slice(0, 2).map((n) => n.code));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearestKey]);

  const toggle = (code) => setConnect((c) => (c.includes(code) ? c.filter((x) => x !== code) : [...c, code]));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await saveJson(isNew ? "/api/admin/nodes" : `/api/admin/nodes/${node._id}`, isNew ? "POST" : "PATCH", { ...f, connectTo: isNew ? connect : [] });
      onSaved(isNew ? `${f.name} added${connect.length ? ` and connected to ${connect.length} point(s)` : ""}.` : `${f.name} saved.`);
    } catch (e) {
      setFields(e.fields || {});
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isNew ? "Add point" : `Edit ${node.name}`} onClose={onClose} onSave={save} busy={busy} error={error} saveText={isNew ? "Add point" : "Save"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" error={fields.code} hint={isNew ? "e.g. SGSIN. Can't be changed later." : "Can't be changed"}>
          <input value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} disabled={!isNew} className={inputCls(fields.code)} />
        </Field>
        <Field label="Name" error={fields.name}>
          <input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls(fields.name)} />
        </Field>
        <Field label="Type" error={fields.type}>
          <select value={f.type} onChange={(e) => set("type", e.target.value)} className={cn(inputCls(fields.type), "cursor-pointer")}>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Region">
          <input value={f.region} onChange={(e) => set("region", e.target.value)} placeholder="e.g. Arabian Sea" className={inputCls()} />
        </Field>
        <Field label="Latitude" error={fields.lat} hint="Right-click a spot in Google Maps to copy it">
          <input type="number" step="any" value={f.lat} onChange={(e) => set("lat", e.target.value)} className={inputCls(fields.lat)} />
        </Field>
        <Field label="Longitude" error={fields.lng}>
          <input type="number" step="any" value={f.lng} onChange={(e) => set("lng", e.target.value)} className={inputCls(fields.lng)} />
        </Field>

        {f.type === "port" && (
          <>
            <Field label="Country">
              <input value={f.country} onChange={(e) => set("country", e.target.value)} className={inputCls()} />
            </Field>
            <Field label="UN/LOCODE" hint="5 letters, e.g. SGSIN">
              <input value={f.unlocode} onChange={(e) => set("unlocode", e.target.value.toUpperCase().slice(0, 5))} className={inputCls()} />
            </Field>
            <Field label="Port cost (USD)" error={fields.portCostUsd}>
              <input type="number" value={f.portCostUsd} onChange={(e) => set("portCostUsd", e.target.value)} className={inputCls(fields.portCostUsd)} />
            </Field>
            <Field label="Average wait (hours)" error={fields.avgWaitHours}>
              <input type="number" value={f.avgWaitHours} onChange={(e) => set("avgWaitHours", e.target.value)} className={inputCls(fields.avgWaitHours)} />
            </Field>
          </>
        )}

        <Field label="Status" hint="Closed = No-go for new plans">
          <select value={f.status} onChange={(e) => set("status", e.target.value)} className={cn(inputCls(), "cursor-pointer")}>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </Field>
        {f.status === "closed" && (
          <Field label="Reason closed">
            <input value={f.closedReason} onChange={(e) => set("closedReason", e.target.value)} className={inputCls()} />
          </Field>
        )}
      </div>

      {/* Connect to (new points only) */}
      {isNew && (
        <div className="mt-5 rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-medium text-slate-700">Connect to (sea lanes)</p>
          {!nearest.length ? (
            <p className="mt-1 text-sm text-slate-500">Enter latitude and longitude to see the nearest points.</p>
          ) : (
            <>
              <p className="mt-1 text-xs text-slate-500">The 2 nearest are ticked. Untick any whose straight line would cross land.</p>
              <ul className="mt-2 flex flex-col gap-1">
                {nearest.map((n) => (
                  <li key={n.code}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sea-50">
                      <input type="checkbox" checked={connect.includes(n.code)} onChange={() => toggle(n.code)} className="h-4 w-4 accent-sea-500" />
                      <span className="text-slate-800">{n.name}</span>
                      <span className="text-xs text-slate-400">({n.type})</span>
                      <span className="ml-auto text-xs text-slate-500">{n.nm.toLocaleString("en-US")} nm</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!connect.length && <p className="mt-2 text-xs font-semibold text-warning-strong">Not connected: routes can't reach this point until you add a lane.</p>}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function NodesTab({ onNotice }) {
  const { data, error, loading, load } = useList("/api/admin/nodes");
  const [dialog, setDialog] = useState(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");

  const all = data?.nodes || [];
  const types = data?.meta?.types || ["port", "waypoint", "chokepoint"];
  const shown = all.filter(
    (n) => (type === "all" || n.type === type) && (!q.trim() || `${n.code} ${n.name} ${n.region}`.toLowerCase().includes(q.trim().toLowerCase()))
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {["all", ...types].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold capitalize",
                type === t ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-sea-50"
              )}
            >
              {t === "all" ? "All" : `${t}s`}
            </button>
          ))}
          <label className="relative sm:w-64">
            <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, name…" className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20" />
          </label>
        </div>
        <button type="button" onClick={() => setDialog("new")} disabled={!data} className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
          <TbPlus className="h-4 w-4" aria-hidden="true" /> Add point
        </button>
      </div>
      {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

      {loading && !data ? (
        <div className="h-48 animate-pulse rounded-xl bg-white" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-sea-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                {["Code", "Name", "Type", "Region", "Lat / Lon", "Lanes", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((n) => (
                <tr key={n._id}>
                  <td className="px-4 py-3 font-mono text-xs">{n.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{n.name}</td>
                  <td className="px-4 py-3 capitalize">{n.type}</td>
                  <td className="px-4 py-3">{n.region || "—"}</td>
                  <td className="px-4 py-3">
                    {n.lat?.toFixed(2)}, {n.lng?.toFixed(2)}
                  </td>
                  <td className={cn("px-4 py-3", !n.lanes && "font-semibold text-danger")}>{n.lanes || "None"}</td>
                  <td className="px-4 py-3">
                    <Pill ok={n.status !== "closed"}>{n.status === "closed" ? "Closed" : "Open"}</Pill>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setDialog(n)} className="cursor-pointer font-semibold text-sea-600 hover:underline">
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
        <NodeDialog
          node={dialog === "new" ? null : dialog}
          types={types}
          allNodes={all}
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