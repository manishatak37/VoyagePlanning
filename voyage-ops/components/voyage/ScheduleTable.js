"use client";
import { useState } from "react";
import { cn, fmtDateTime } from "@/lib/format";

const FLAG = {
  nogo: ["bg-danger-soft text-danger", "No-go"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
};

export default function ScheduleTable({ schedule = [] }) {
  const [showAll, setShowAll] = useState(false);
  const last = schedule.length - 1;

  // Key points: start, end, ports, chokepoints, flagged
  const isKey = (s, i) => i === 0 || i === last || s.flag || s.kind === "chokepoint" || s.kind === "port";
  const rows = schedule.map((s, i) => ({ ...s, i })).filter((s) => showAll || isKey(s, s.i));
  const hidden = schedule.length - rows.length;

  if (!schedule.length) return <p className="text-sm text-slate-500">No schedule yet.</p>;

  return (
    <div>
      <p className="mb-3 text-xs text-slate-500">Planned times from the approved plan. Times between points are estimated by distance.</p>
      <ol className="relative flex flex-col">
        {rows.map((s, idx) => {
          const [cls, label] = FLAG[s.flag] || [];
          const endpoint = s.i === 0 || s.i === last;
          return (
            <li key={`${s.node}-${s.i}`} className="relative flex gap-3 pb-4 last:pb-0">
              {idx < rows.length - 1 && <span className="absolute left-[7px] top-4 h-full w-0.5 bg-sea-100" />}
              <span
                className={cn(
                  "relative z-[1] mt-1 h-4 w-4 shrink-0 rounded-full border-2 bg-white",
                  endpoint ? "border-sea-700 bg-sea-700" : s.flag ? "border-warning" : "border-sea-300"
                )}
              />
              <div className="flex flex-1 flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("text-sm", endpoint ? "font-semibold text-sea-900" : "text-slate-800")}>{s.name}</span>
                  {s.kind === "chokepoint" && <span className="rounded-full bg-sea-100 px-2 py-0.5 text-xs font-semibold text-sea-700">Chokepoint</span>}
                  {label && <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{label}</span>}
                </div>
                <span className="text-xs text-slate-500">
                  {s.i === 0 ? "Depart " : s.i === last ? "Arrive " : ""}
                  {fmtDateTime(s.eta)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {(hidden > 0 || showAll) && (
        <button type="button" onClick={() => setShowAll((x) => !x)} className="mt-3 cursor-pointer text-sm font-semibold text-sea-600 hover:underline">
          {showAll ? "Show key points only" : `Show all ${schedule.length} points (+${hidden} waypoints)`}
        </button>
      )}
    </div>
  );
}