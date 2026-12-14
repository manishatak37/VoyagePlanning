"use client";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { TbAlertTriangle, TbShieldCheck, TbRoute, TbShip, TbCircleCheck, TbCircleX } from "react-icons/tb";

const RouteMap = dynamic(() => import("@/components/map/RouteMap"), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-slate-100 text-sm text-slate-500">Loading map…</div>,
});

const cn = (...c) => c.filter(Boolean).join(" ");

const fmtUTC = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  return `${x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}, ${x.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })}`;
};
const nm = (v) => (v == null ? "—" : `${Number(v).toLocaleString("en-US")} nm`);

const STATUS = {
  nogo: { label: "No-go", badge: "bg-danger-soft text-danger", tile: "bg-danger-soft text-danger", dot: "bg-danger" },
  avoid: { label: "Avoid", badge: "bg-risk-high-soft text-risk-high", tile: "bg-risk-high-soft text-risk-high", dot: "bg-risk-high" },
  caution: { label: "Caution", badge: "bg-warning-soft text-warning-strong", tile: "bg-warning-soft text-warning-strong", dot: "bg-warning" },
  clear: { label: "Clear", badge: "bg-success-soft text-success", tile: "bg-success-soft text-success", dot: "bg-success" },
};
const ORDER = ["nogo", "avoid", "caution", "clear"];

function Badge({ status }) {
  const s = STATUS[status] || STATUS.clear;
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", s.badge)}>{s.label}</span>;
}

function Card({ title, icon: Icon, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        {Icon && <Icon className="h-5 w-5 text-sea-700" aria-hidden="true" />}
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-right text-sm font-medium text-slate-900">{value}</span>
    </div>
  );
}

export default function RiskAssessment({ result }) {
  const { limits, counts, flagged = [], outlook = {}, warnings = [], setup, riskZones = [] } = result;

  const corridorNodes = useMemo(
    () => result.nodes.filter((n) => n.inCorridor).sort((a, b) => a.distFromOriginNm - b.distFromOriginNm),
    [result]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Map */}
        <div className="flex flex-col gap-3 lg:col-span-2">
          <div className="h-[460px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:h-[540px]">
            <RouteMap nodes={result.nodes} edges={result.edges} zones={riskZones} colorBy="status" />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-md border border-slate-200 bg-white px-4 py-3">
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="block h-2.5 w-2.5 rounded-full bg-sea-900" /> Origin / destination
            </span>
            {ORDER.map((k) => (
              <span key={k} className="flex items-center gap-1.5 text-xs text-slate-600">
                <span className={cn("block h-2.5 w-2.5 rounded-full", STATUS[k].dot)} /> {STATUS[k].label}
              </span>
            ))}
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="block h-2.5 w-2.5 rotate-45 rounded-[1px] bg-slate-500" /> Chokepoint
            </span>
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="block h-2.5 w-2.5 rounded-full bg-slate-300" /> Outside corridor
            </span>
          </div>
        </div>

        {/* Side panel */}
        <aside className="flex flex-col gap-4">
          <Card title="Risk check" icon={TbShieldCheck}>
            <div className="grid grid-cols-2 gap-2">
              {ORDER.map((k) => (
                <div key={k} className={cn("rounded-md px-3 py-2", STATUS[k].tile)}>
                  <p className="text-xs opacity-80">{STATUS[k].label}</p>
                  <p className="text-xl font-semibold">{counts.nodes[k] ?? 0}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Corridor nodes. Lanes: {counts.lanes.nogo} No-go · {counts.lanes.avoid} Avoid · {counts.lanes.caution} Caution.
            </p>
          </Card>

          <Card title="Route outlook" icon={TbRoute}>
            {Object.entries(outlook).map(([label, o]) => (
              <div key={label} className="flex items-start justify-between gap-4 py-1.5">
                <span className="flex items-center gap-2 text-sm text-slate-700">
                  {o.possible ? (
                    <TbCircleCheck className="h-4 w-4 text-success" aria-hidden="true" />
                  ) : (
                    <TbCircleX className="h-4 w-4 text-danger" aria-hidden="true" />
                  )}
                  {label}
                </span>
                <span className="text-right text-sm font-medium text-slate-900">{o.possible ? `Possible · ~${nm(o.distanceNm)}` : "No route"}</span>
              </div>
            ))}
            <p className="mt-2 text-xs text-slate-500">Safest stays out of piracy zones. All routes avoid No-go areas.</p>
          </Card>

          <Card title={`Limits for ${setup.vessel.name}`} icon={TbShip}>
            <Row label="Waves: caution / no-go" value={`${limits.waveCaution} m / ${limits.waveMax} m`} />
            <Row label="Wind: caution / no-go" value={`${limits.windCaution} kn / ${limits.windMax} kn`} />
            <Row label="Draft (checked at canals)" value={limits.draftM ? `${limits.draftM} m` : "Not set"} />
            <p className="mt-2 text-xs text-slate-500">Only real forecasts can cause a weather No-go. Seasonal estimates give Caution at most.</p>
          </Card>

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
        </aside>
      </div>

      {/* Flagged list */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">Flagged points and lanes</h3>
          <p className="mt-0.5 text-sm text-slate-500">Worst first. Times are UTC arrival estimates.</p>
        </div>
        {flagged.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-slate-500">Nothing flagged. Every corridor node and lane is clear.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {flagged.map((f) => (
              <li key={`${f.kind}-${f.id}`} className="flex flex-wrap items-start justify-between gap-4 px-6 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {f.name}
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {f.kind === "lane" ? "Lane" : f.eta ? `Arrive ~ ${fmtUTC(f.eta)}` : ""}
                    </span>
                  </p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                    {f.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
                <Badge status={f.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">All corridor nodes</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                {["Node", "Arrive ~ (UTC)", "Waves", "Wind", "Status", "Reasons"].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 first:pl-6 last:pr-6">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {corridorNodes.map((n) => {
                const w = n.weatherAtEta;
                return (
                  <tr key={n.code} className="align-top transition-colors hover:bg-sea-50">
                    <td className="py-3 pl-6 pr-4">
                      <p className="font-medium text-slate-900">{n.name}</p>
                      <p className="text-xs text-slate-500">{n.code}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{fmtUTC(n.eta)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{w?.waveHeightM != null ? `${w.waveHeightM} m` : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{w?.windSpeedKn != null ? `${w.windSpeedKn} kn` : "—"}</td>
                    <td className="px-4 py-3">
                      <Badge status={n.riskStatus} />
                    </td>
                    <td className="py-3 pl-4 pr-6">
                      {n.reasons?.length ? (
                        <ul className="flex flex-col gap-0.5">
                          {n.reasons.map((r) => (
                            <li key={r.text} className={cn("text-xs", r.status === "info" ? "text-slate-400" : "text-slate-700")}>
                              {r.text}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}