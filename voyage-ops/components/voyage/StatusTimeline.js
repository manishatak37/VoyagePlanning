import { TbCheck, TbX } from "react-icons/tb";
import { cn, fmtDay } from "@/lib/format";

const STEPS = [
  ["Draft", "Draft"],
  ["Submitted", "Submitted"],
  ["Approved", "Approved"],
  ["Active", "In transit"],
  ["Completed", "Completed"],
];
const EFFECTIVE = { Optimized: "Draft", Rejected: "Submitted", ReplanProposed: "Active" };

export default function StatusTimeline({ status, history = [], createdAt }) {
  const rejected = status === "Rejected";
  const cur = STEPS.findIndex(([k]) => k === (EFFECTIVE[status] || status));
  const dateOf = (to) => (to === "Draft" ? createdAt : [...history].reverse().find((h) => h.to === to)?.at);

  return (
    <ol className="flex w-full items-start">
      {STEPS.map(([key, label], i) => {
        const isRejectStep = rejected && key === "Approved";
        const done = i < cur || (i === cur && key === "Completed");
        const current = i === cur && !done;
        const date = dateOf(isRejectStep ? "Rejected" : key);
        return (
          <li key={key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn("absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2", i <= cur ? "bg-success" : "bg-slate-200")} />}
            <span
              className={cn(
                "relative z-[1] grid h-8 w-8 place-items-center rounded-full border-2 text-xs font-bold",
                isRejectStep
                  ? "border-danger bg-danger text-white"
                  : done
                  ? "border-success bg-success text-white"
                  : current
                  ? "border-sea-500 bg-white text-sea-600 ring-4 ring-sea-500/20"
                  : "border-slate-300 bg-white text-slate-400"
              )}
            >
              {isRejectStep ? <TbX className="h-4 w-4" /> : done ? <TbCheck className="h-4 w-4" /> : i + 1}
            </span>
            <span
              className={cn(
                "mt-2 text-xs font-semibold sm:text-sm",
                isRejectStep ? "text-danger" : current ? "text-sea-700" : done ? "text-slate-900" : "text-slate-400"
              )}
            >
              {isRejectStep ? "Rejected" : label}
            </span>
            <span className="text-xs text-slate-400">{date && (done || current || isRejectStep) ? fmtDay(date) : " "}</span>
          </li>
        );
      })}
    </ol>
  );
}