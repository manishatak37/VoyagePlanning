"use client";
import {
  TbAlertTriangle,
  TbBolt,
  TbShieldCheck,
  TbCurrencyDollar,
  TbStarFilled,
  TbAnchor,
  TbShip,
  TbFlag,
  TbBuildingWarehouse,
  TbLeaf,
  TbCalendarCheck,
  TbCalendarX,
  TbInfoCircle,
} from "react-icons/tb";

const cn = (...c) => c.filter(Boolean).join(" ");

const fmtDay = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
const fmtUTC = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  return `${x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}, ${x.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })}`;
};
const usd = (v) => {
  if (v == null) return "—";
  const a = Math.abs(v);
  const s = a >= 1e6 ? `$${(a / 1e6).toFixed(2)}M` : a >= 1000 ? `$${Math.round(a / 1000).toLocaleString("en-US")}K` : `$${Math.round(a)}`;
  return v < 0 ? `−${s}` : s;
};
const num = (v) => Number(v).toLocaleString("en-US");

const ROUTE_STYLE = {
  Fastest: { chip: "bg-sea-100 text-sea-700", Icon: TbBolt },
  Safest: { chip: "bg-success-soft text-success", Icon: TbShieldCheck },
  Cheapest: { chip: "bg-warning-soft text-warning-strong", Icon: TbCurrencyDollar },
};

const PARTS = [
  { key: "fuelUsd", label: "Fuel", bar: "bg-sea-500" },
  { key: "timeUsd", label: "Vessel time", bar: "bg-sea-300" },
  { key: "tollsUsd", label: "Canal tolls", bar: "bg-warning" },
  { key: "portsUsd", label: "Port costs", bar: "bg-slate-400" },
];

const TIMELINE_ICON = { depart: TbAnchor, canal: TbShip, arrive: TbFlag, berth: TbBuildingWarehouse };

function Badge({ cls, children }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>{children}</span>;
}

function LabelChips({ labels }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((l) => {
        const s = ROUTE_STYLE[l];
        if (!s) return null;
        return (
          <Badge key={l} cls={s.chip}>
            <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {l}
          </Badge>
        );
      })}
    </div>
  );
}

function DeadlineBadge({ gap }) {
  if (gap == null) return <Badge cls="bg-slate-100 text-slate-600">No deadline</Badge>;
  if (gap >= 0)
    return (
      <Badge cls="bg-success-soft text-success">
        <TbCalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {gap === 0 ? "On the deadline" : `${gap} days early`}
      </Badge>
    );
  return (
    <Badge cls="bg-danger-soft text-danger">
      <TbCalendarX className="h-3.5 w-3.5" aria-hidden="true" />
      {Math.abs(gap)} days late
    </Badge>
  );
}

function Section({ title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-6 py-4">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export default function CostEta({ result }) {
  const { options = [], setup, warnings = [] } = result;
  const rec = options.find((o) => o.recommended) || options[0];
  const maxTotal = Math.max(...options.map((o) => o.totalCostUsd), 1);

  const rows = [
    ["Total cost", (o) => usd(o.totalCostUsd), true],
    ["vs cheapest", (o) => (o.vsCheapestUsd === 0 ? "Cheapest" : `+${usd(o.vsCheapestUsd)}`)],
    ["Fuel cost", (o) => usd(o.breakdown.fuelUsd)],
    ["Vessel time cost", (o) => usd(o.breakdown.timeUsd)],
    ["Canal tolls", (o) => (o.breakdown.tollsUsd ? usd(o.breakdown.tollsUsd) : "—")],
    ["Port costs", (o) => usd(o.breakdown.portsUsd)],
    ["Fuel used", (o) => `${num(o.breakdown.fuelTons)} t`],
    ["CO₂", (o) => `${num(o.co2Tons)} t`],
    ["Distance", (o) => `${num(o.distanceNm)} nm`],
    ["Sailing", (o) => `${o.breakdown.sailingDays} days`],
    ["Canal waiting", (o) => `${o.inputsUsed.waitHours} h`],
    ["Days to berth", (o) => `${o.totalDaysToBerth} days`],
    ["Arrive off port (UTC)", (o) => fmtUTC(o.eta)],
    ["At berth (UTC)", (o) => fmtUTC(o.berthEta)],
    ["Deadline", (o) => (o.deadlineGapDays == null ? "No deadline" : o.deadlineGapDays >= 0 ? `${o.deadlineGapDays} days early` : `${Math.abs(o.deadlineGapDays)} days late`)],
    ["Cost per tonne of cargo", (o) => (o.costPerTonUsd != null ? `$${o.costPerTonUsd}` : "—")],
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Recommendation */}
      {rec && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-sea-500 bg-sea-50 px-4 py-3 text-sm text-sea-800">
          <TbStarFilled className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Recommended: {rec.labels.join(" & ")}</span> · {usd(rec.totalCostUsd)} · at berth {fmtDay(rec.berthEta)}
            {rec.vsCheapestUsd > 0 && ` · ${usd(rec.vsCheapestUsd)} more than the cheapest option`}
          </span>
        </div>
      )}

      {/* Cost cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {options.map((o) => (
          <div
            key={o.id}
            className={cn("rounded-xl border bg-white p-6 shadow-sm", o.recommended ? "border-sea-500 ring-4 ring-sea-500/10" : "border-slate-200")}
          >
            <div className="flex items-start justify-between gap-2">
              <LabelChips labels={o.labels} />
              {o.recommended && (
                <Badge cls="bg-sea-500 text-white">
                  <TbStarFilled className="h-3 w-3" aria-hidden="true" />
                  Recommended
                </Badge>
              )}
            </div>
            {o.fallback && <p className="mt-2 text-xs font-medium text-risk-high">Least-risk route: no fully safe option exists</p>}

            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Total voyage cost</p>
            <p className="text-3xl font-bold text-sea-900">{usd(o.totalCostUsd)}</p>
            <p className={cn("text-sm", o.isCheapest ? "font-medium text-success" : "text-slate-500")}>
              {o.isCheapest ? "Cheapest option" : `+${usd(o.vsCheapestUsd)} vs cheapest`}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Days to berth</p>
                <p className="font-semibold text-slate-900">
                  {o.totalDaysToBerth} days {o.isQuickest && <span className="text-xs font-medium text-sea-600">· quickest</span>}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">At berth</p>
                <p className="font-semibold text-slate-900">{fmtDay(o.berthEta)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">CO₂</p>
                <p className="flex items-center gap-1 font-semibold text-slate-900">
                  <TbLeaf className="h-4 w-4 text-success" aria-hidden="true" />
                  {num(o.co2Tons)} t
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Per tonne cargo</p>
                <p className="font-semibold text-slate-900">{o.costPerTonUsd != null ? `$${o.costPerTonUsd}` : "—"}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              <DeadlineBadge gap={o.deadlineGapDays} />
              {o.canalsUsed.length > 0 && <Badge cls="bg-slate-100 text-slate-700">Via {o.canalsUsed.join(", ")}</Badge>}
              {o.flags.avoid > 0 && <Badge cls="bg-risk-high-soft text-risk-high">{o.flags.avoid} Avoid</Badge>}
              {o.nogo > 0 && <Badge cls="bg-danger-soft text-danger">{o.nogo} No-go</Badge>}
            </div>
          </div>
        ))}
      </div>

      {/* Cost breakdown bars */}
      <Section title="Where the money goes" subtitle="Bar length is relative to the most expensive route.">
        <div className="flex flex-col gap-5 px-6 py-5">
          {options.map((o) => (
            <div key={o.id}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <LabelChips labels={o.labels} />
                <span className="text-sm font-semibold text-slate-900">{usd(o.totalCostUsd)}</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="flex h-full" style={{ width: `${(o.totalCostUsd / maxTotal) * 100}%` }}>
                  {PARTS.map((p) => {
                    const v = o.breakdown[p.key];
                    if (!v) return null;
                    return <div key={p.key} className={cn("h-full", p.bar)} style={{ width: `${(v / o.totalCostUsd) * 100}%` }} title={`${p.label}: ${usd(v)}`} />;
                  })}
                </div>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                {PARTS.map((p) => (
                  <span key={p.key} className="flex items-center gap-1.5">
                    <span className={cn("block h-2 w-2 rounded-full", p.bar)} />
                    {p.label} {usd(o.breakdown[p.key])}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ETA timeline */}
      <Section title="Timeline" subtitle="Key moments for each route. Times are UTC.">
        <div className="flex flex-col divide-y divide-slate-100">
          {options.map((o) => (
            <div key={o.id} className="px-6 py-4">
              <LabelChips labels={o.labels} />
              <ol className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-0">
                {o.timeline.map((t, i) => {
                  const Icon = TIMELINE_ICON[t.kind] || TbShip;
                  return (
                    <li key={`${t.kind}-${i}`} className="relative flex gap-3 sm:flex-1 sm:flex-col sm:items-center sm:text-center">
                      {i < o.timeline.length - 1 && (
                        <span className="absolute left-1/2 top-4 hidden h-0.5 w-full bg-sea-200 sm:block" aria-hidden="true" />
                      )}
                      <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sea-100 text-sea-700">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="sm:mt-2">
                        <p className="text-sm font-semibold text-slate-900">{t.label}</p>
                        <p className="text-xs text-slate-500">{fmtUTC(t.time)}</p>
                        {t.note && <p className="text-xs text-slate-400">{t.note}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      {/* Comparison table */}
      <Section
        title="Full comparison"
        subtitle={`${setup.vessel.name}: ${setup.vessel.speedKnots} kn, ${setup.vessel.fuelPerDayTons} t fuel/day, ${usd(setup.vessel.dailyCostUsd)}/day vessel cost. Fuel at $${setup.fuelPriceUsdPerTon}/t.`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <th className="py-2.5 pl-6 pr-4" />
                {options.map((o) => (
                  <th key={o.id} className={cn("px-4 py-2.5 last:pr-6", o.recommended && "bg-sea-50")}>
                    <LabelChips labels={o.labels} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(([label, get, strong]) => (
                <tr key={label}>
                  <td className="whitespace-nowrap py-3 pl-6 pr-4 text-slate-500">{label}</td>
                  {options.map((o) => (
                    <td
                      key={o.id}
                      className={cn("whitespace-nowrap px-4 py-3 last:pr-6", strong ? "font-semibold text-sea-900" : "font-medium text-slate-900", o.recommended && "bg-sea-50")}
                    >
                      {get(o)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-warning-strong">
            <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />
            Things to know
          </p>
          <ul className="mt-1 list-disc pl-5 text-sm text-warning-strong">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-slate-500">
        <TbInfoCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Vessel time cost counts every day from departure to berth, including canal queues and port waiting. Daily vessel cost, canal tolls and port
        costs are demo values. CO₂ uses 3.114 t per t of heavy fuel oil.
      </p>
    </div>
  );
}