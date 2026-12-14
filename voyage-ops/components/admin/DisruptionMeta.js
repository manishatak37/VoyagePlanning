import { TbCloudStorm, TbFlame, TbSkull, TbBan, TbInfoCircle } from "react-icons/tb";
import { cn } from "@/lib/format";

export const TYPE_META = {
  Storm: { icon: TbCloudStorm, chip: "bg-sea-100 text-sea-700", color: "#1d6fa5", hint: "Bad weather area. New plans treat it as No-go." },
  Conflict: { icon: TbFlame, chip: "bg-danger-soft text-danger", color: "#dc2626", hint: "Conflict area. New plans treat it as No-go." },
  Piracy: { icon: TbSkull, chip: "bg-risk-high-soft text-risk-high", color: "#ea580c", hint: "Piracy area. Only Fastest/Cheapest may pass (Avoid)." },
  Closure: { icon: TbBan, chip: "bg-danger-soft text-danger", color: "#b91c1c", hint: "Close a canal, strait, chokepoint or port." },
  Advisory: { icon: TbInfoCircle, chip: "bg-slate-100 text-slate-700", color: "#64748b", hint: "Message only. Plans are not changed." },
};

export function TypeBadge({ type, className }) {
  const m = TYPE_META[type] || TYPE_META.Advisory;
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none", m.chip, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {type}
    </span>
  );
}

export function SeverityBadge({ value }) {
  const cls = value >= 7 ? "bg-danger text-white" : value >= 4 ? "bg-warning-soft text-warning-strong" : "bg-slate-100 text-slate-600";
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>Severity {value}</span>;
}