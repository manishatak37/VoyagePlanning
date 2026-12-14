import { cn, usdShort, fmtDay, daysBetween } from "@/lib/format";

const CHIP = {
  Fastest: "bg-sea-100 text-sea-700",
  Safest: "bg-success-soft text-success",
  Cheapest: "bg-warning-soft text-warning-strong",
};

export default function RouteCompareTable({ options = [], selectedId, departureDate }) {
  const chosen = options.find((o) => String(o._id) === String(selectedId));
  const sorted = [...options].sort((a, b) => (String(b._id) === String(selectedId)) - (String(a._id) === String(selectedId)));

  const diff = (o, key, fmt) => {
    if (!chosen || o === chosen || o[key] == null || chosen[key] == null) return null;
    const d = o[key] - chosen[key];
    if (Math.abs(d) < 0.5) return null;
    return <span className={cn("block text-xs", d > 0 ? "text-danger" : "text-success")}>{d > 0 ? "+" : "−"}{fmt(Math.abs(d))}</span>;
  };

  const rows = [
    ["Via", (o) => (o.canalsUsed?.length ? o.canalsUsed.join(", ") : "No canals")],
    ["Distance", (o) => `${Math.round(o.distanceNm || 0).toLocaleString("en-US")} nm`],
    [
      "Days to berth",
      (o) => {
        const d = daysBetween(departureDate, o.berthEta) ?? (o.durationHours || 0) / 24;
        return (
          <>
            {d.toFixed(1)} d
            {diff(o, "durationHours", (h) => `${(h / 24).toFixed(1)} d`)}
          </>
        );
      },
    ],
    ["At berth", (o) => fmtDay(o.berthEta)],
    [
      "Total cost",
      (o) => (
        <>
          <span className="font-semibold">{usdShort(o.totalCostUsd)}</span>
          {diff(o, "totalCostUsd", usdShort)}
        </>
      ),
    ],
    ["CO₂", (o) => `${Math.round(o.co2Tons || 0).toLocaleString("en-US")} t`],
    [
      "Flags",
      (o) => (
        <span className="flex flex-wrap gap-1">
          {o.flags?.avoid ? <span className="rounded-full bg-risk-high-soft px-2 py-0.5 text-xs font-semibold text-risk-high">{o.flags.avoid} Avoid</span> : null}
          {o.flags?.caution ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-strong">{o.flags.caution} Caution</span> : null}
          {!o.flags?.avoid && !o.flags?.caution && <span className="text-xs text-success">All clear</span>}
        </span>
      ),
    ],
    [
      "Deadline",
      (o) =>
        o.meetsDeadline == null ? "—" : o.meetsDeadline ? <span className="text-success">Meets</span> : <span className="font-semibold text-danger">Misses</span>,
    ],
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead>
          <tr>
            <th className="w-32 py-2 pr-3" />
            {sorted.map((o) => {
              const isChosen = o === chosen;
              return (
                <th key={String(o._id)} className={cn("rounded-t-lg px-3 py-2 align-bottom", isChosen && "bg-sea-50")}>
                  {isChosen && <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-sea-600">Chosen</span>}
                  <span className="flex flex-wrap gap-1">
                    {(o.labels || []).map((l) => (
                      <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[l] || "bg-slate-100 text-slate-600")}>
                        {l}
                      </span>
                    ))}
                    {o.recommended && <span className="rounded-full bg-sea-500 px-2 py-0.5 text-xs font-semibold text-white">Recommended</span>}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(([label, render]) => (
            <tr key={label}>
              <td className="py-2 pr-3 text-slate-500">{label}</td>
              {sorted.map((o) => (
                <td key={String(o._id)} className={cn("px-3 py-2 text-slate-900", o === chosen && "bg-sea-50")}>
                  {render(o)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}