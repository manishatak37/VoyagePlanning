"use client";
import { useCallback, useEffect, useState } from "react";
import { TbX, TbAlertTriangle } from "react-icons/tb";
import { cn } from "@/lib/format";

export const inputCls = (err) =>
  cn(
    "mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 text-sm outline-none focus:ring-4 disabled:bg-slate-50 disabled:text-slate-500",
    err ? "border-danger focus:ring-danger/20" : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20"
  );

export function Field({ label, error, hint, className, children }) {
  return (
    <label className={cn("block", className)}>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Modal({ title, onClose, onSave, busy, error, saveText = "Save", children }) {
  return (
    <div className="fixed inset-0 z-[2000] grid place-items-center overflow-y-auto bg-slate-900/40 p-4" role="dialog" aria-modal="true">
      <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <TbX className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {error && (
          <p className="mx-6 mb-4 flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
            Cancel
          </button>
          <button type="button" onClick={onSave} disabled={busy} className="cursor-pointer rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
            {busy ? "Saving…" : saveText}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pill({ ok, children }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", ok ? "bg-success-soft text-success" : "bg-slate-100 text-slate-500")}>{children}</span>;
}

/* Load a list from an API */
export function useList(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(url, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load");
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, load };
}

/* Save (POST new / PATCH existing) with field errors */
export async function saveJson(url, method, body) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(d.error || "Couldn't save");
    err.fields = d.fields || {};
    throw err;
  }
  return d;
}