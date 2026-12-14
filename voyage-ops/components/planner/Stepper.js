"use client";
import { TbCheck } from "react-icons/tb";

const cn = (...c) => c.filter(Boolean).join(" ");

// Tailwind needs full class names, so map counts to classes
const COLS = { 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5", 6: "grid-cols-6", 7: "grid-cols-7", 8: "grid-cols-8" };
const SPAN = { 1: "col-span-1", 2: "col-span-2", 3: "col-span-3", 4: "col-span-4", 5: "col-span-5", 6: "col-span-6" };

const CIRCLE = {
  done: "bg-sea-500 border-2 border-sea-500 text-white",
  currentDone: "bg-sea-500 border-2 border-sea-500 text-white ring-4 ring-sea-500/20",
  current: "bg-white border-2 border-sea-500 text-sea-600 ring-4 ring-sea-500/20",
  running: "bg-white border-2 border-sea-500 text-sea-600 ring-4 ring-sea-500/20",
  pending: "bg-white border border-slate-300 text-slate-400",
  failed: "bg-danger border-2 border-danger text-white",
  stale: "bg-warning-soft border-2 border-warning text-warning-strong",
  skipped: "bg-white border border-dashed border-slate-300 text-slate-400",
};

const SUBTEXT = {
  running: ["Running…", "text-sea-600"],
  failed: ["Failed", "text-danger"],
  stale: ["Out of date", "text-warning-strong"],
  skipped: ["Skipped", "text-slate-400"],
};

/**
 * steps:    [{ key, label, phase, phaseHint?, optional? }]
 * current:  index of the step being shown
 * statuses: ["done" | "running" | "pending" | "failed" | "stale" | "skipped", ...]
 * statusText: optional text under the current step (overrides default)
 * onStepClick(index): called when a done / stale / failed step is clicked
 */
export default function Stepper({ steps, current, statuses = [], statusText, onStepClick }) {
  const n = steps.length;

  // Group consecutive steps with the same phase
  const phases = [];
  steps.forEach((s, i) => {
    const last = phases[phases.length - 1];
    if (last && last.name === s.phase) {
      last.span++;
      last.indexes.push(i);
    } else {
      phases.push({ name: s.phase, hint: s.phaseHint, span: 1, indexes: [i] });
    }
  });

  const stateOf = (i) => {
    const st = statuses[i] || "pending";
    if (i === current && st === "pending") return "current";
    if (i === current && st === "done") return "currentDone";
    return st;
  };

  const subText = (i) => {
    const st = stateOf(i);
    if (i === current && statusText) return [statusText, st === "failed" ? "text-danger" : "text-sea-600"];
    if (SUBTEXT[st]) return SUBTEXT[st];
    if (steps[i].optional && (st === "pending" || st === "current")) return ["Optional", "text-slate-400"];
    return null;
  };

  const currentSub = subText(current);

  return (
    <div className="w-full">
      {/* Phase labels */}
      <div className={cn("mb-3 hidden sm:grid", COLS[n])}>
        {phases.map((p) => {
          const active = p.indexes.includes(current);
          return (
            <div key={p.name} className={cn(SPAN[p.span], "px-2")}>
              <div className={cn("border-b-2 pb-1", active ? "border-sea-500" : "border-slate-200")}>
                <span className={cn("text-xs font-semibold uppercase tracking-wide", active ? "text-sea-700" : "text-slate-500")}>
                  {p.name}
                </span>
                {p.hint && <span className="ml-1 text-xs text-slate-400">· {p.hint}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Steps */}
      <ol className={cn("grid", COLS[n])}>
        {steps.map((s, i) => {
          const st = stateOf(i);
          const clickable = !!onStepClick && i !== current && ["done", "stale", "failed"].includes(statuses[i]);
          const lineDone = i < n - 1 && statuses[i] === "done" && i < current;
          const sub = subText(i);
          const isCurrent = i === current;

          return (
            <li key={s.key} className="relative flex flex-col items-center">
              {i < n - 1 && (
                <span
                  className={cn("absolute left-1/2 top-4 h-0.5 w-full -translate-y-1/2", lineDone ? "bg-sea-500" : "bg-slate-200")}
                  aria-hidden="true"
                />
              )}

              <button
                type="button"
                onClick={clickable ? () => onStepClick(i) : undefined}
                disabled={!clickable}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${s.label}`}
                className={cn(
                  "relative z-10 grid h-8 w-8 place-items-center rounded-full text-sm font-semibold transition",
                  CIRCLE[st],
                  clickable ? "cursor-pointer hover:ring-4 hover:ring-sea-500/20" : "cursor-default"
                )}
              >
                {st === "running" ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                ) : st === "done" || st === "currentDone" ? (
                  <TbCheck className="h-4 w-4" aria-hidden="true" />
                ) : st === "failed" ? (
                  "!"
                ) : (
                  i + 1
                )}
              </button>

              <span
                className={cn(
                  "mt-2 hidden px-1 text-center text-xs sm:block",
                  isCurrent ? "font-semibold text-sea-700" : statuses[i] === "done" ? "font-medium text-slate-700" : "text-slate-500"
                )}
              >
                {s.label}
              </span>
              {sub && <span className={cn("mt-0.5 hidden text-center text-xs sm:block", sub[1])}>{sub[0]}</span>}
            </li>
          );
        })}
      </ol>

      {/* Mobile: show only the current step name */}
      <p className="mt-3 text-sm text-slate-700 sm:hidden">
        <span className="font-semibold">Step {current + 1} of {n}</span> · {steps[current]?.label}
        {currentSub && <span className={cn("ml-1", currentSub[1])}>· {currentSub[0]}</span>}
      </p>
    </div>
  );
}