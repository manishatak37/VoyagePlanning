"use client";
import { useEffect, useState } from "react";
import { TbX, TbAlertTriangle, TbPlayerPlay, TbFlag } from "react-icons/tb";
import { fmtDateTime } from "@/lib/format";

// Date → "YYYY-MM-DDTHH:mm" in local time (for <input type="datetime-local">)
const toInput = (d) => {
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const span = (h) => (Math.abs(h) >= 24 ? `${(Math.abs(h) / 24).toFixed(1)} days` : `${Math.round(Math.abs(h))} h`);

// mode: "start" | "complete" | null (closed)
export default function VoyageActionDialog({ mode, voyageNo, plannedAt, minAt, onClose, onConfirm, busy, error }) {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (mode) setValue(toInput(new Date()));
  }, [mode]);

  if (!mode) return null;
  const start = mode === "start";
  const at = value ? new Date(value) : null;
  const now = Date.now();

  let problem = "";
  if (!at || isNaN(at.getTime())) problem = "Pick a date and time.";
  else if (at.getTime() > now + 5 * 60000) problem = "The time can't be in the future.";
  else if (start && at.getTime() < now - 7 * 86400000) problem = "Departure can't be more than 7 days ago.";
  else if (!start && minAt && at <= new Date(minAt)) problem = "Arrival must be after the departure time.";

  const diffH = at && plannedAt && !problem ? (at.getTime() - new Date(plannedAt).getTime()) / 3600000 : null;
  const diffText = diffH == null ? "" : Math.abs(diffH) < 1 ? "On time" : `${span(diffH)} ${diffH > 0 ? "late" : "early"}`;
  const warn = diffH != null && Math.abs(diffH) > 24;

  return (
    <div className="fixed inset-0 z-[2000] grid place-items-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {start ? "Start voyage" : "Mark completed"} · {voyageNo}
          </h2>
          <button type="button" onClick={onClose} disabled={busy} className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <TbX className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5">
          <label htmlFor="action-at" className="block text-sm font-medium text-slate-700">
            {start ? "Departed at" : "Arrived at berth"}
          </label>
          <input
            id="action-at"
            type="datetime-local"
            value={value}
            max={toInput(new Date())}
            onChange={(e) => setValue(e.target.value)}
            disabled={busy}
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20"
          />
          <p className="mt-2 text-sm text-slate-600">
            Planned {start ? "departure" : "at berth"}: <span className="font-medium">{fmtDateTime(plannedAt)}</span>
            {diffText && <span className={warn ? "font-semibold text-warning-strong" : "text-slate-500"}> · {diffText}</span>}
          </p>

          {(problem || warn) && (
            <p className={`mt-3 flex items-start gap-2 rounded-md px-3 py-2 text-sm ${problem ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning-strong"}`}>
              <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {problem || (start ? "This is more than a day away from the planned departure. It's saved for the record; the ship still follows the approved plan." : "This is more than a day away from the planned arrival.")}
            </p>
          )}
          {error && <p className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          <p className="mt-3 text-xs text-slate-500">This can't be undone.</p>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={onClose} disabled={busy} className="cursor-pointer rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(at.toISOString())}
            disabled={busy || !!problem}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
            ) : start ? (
              <TbPlayerPlay className="h-4 w-4" aria-hidden="true" />
            ) : (
              <TbFlag className="h-4 w-4" aria-hidden="true" />
            )}
            {start ? "Start voyage" : "Mark completed"}
          </button>
        </div>
      </div>
    </div>
  );
}