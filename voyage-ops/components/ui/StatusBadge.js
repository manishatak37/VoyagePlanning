import { cn } from "@/lib/format";

const STYLES = {
  Draft: ["bg-slate-100 text-slate-700", "Draft"],
  Optimized: ["bg-slate-100 text-slate-700", "Draft"],
  Submitted: ["bg-warning-soft text-warning-strong", "Pending approval"],
  Approved: ["bg-success-soft text-success", "Approved"],
  Rejected: ["bg-danger-soft text-danger", "Rejected"],
  Active: ["bg-sea-100 text-sea-700", "In transit"],
  ReplanProposed: ["bg-warning-soft text-warning-strong", "Replan pending"],
  Completed: ["bg-sea-700 text-white", "Completed"],
  Cancelled: ["bg-slate-100 text-slate-500", "Cancelled"],
};

export default function StatusBadge({ status, className }) {
  const [cls, label] = STYLES[String(status || "").replace(/\s/g, "")] || STYLES.Draft;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", cls, className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}