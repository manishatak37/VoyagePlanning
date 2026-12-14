"use client";
import { useMemo } from "react";
import { TbAlertTriangle, TbCircleCheck, TbClock, TbLock, TbMapPin, TbRoute } from "react-icons/tb";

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
const fmtDay = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
const nm = (v) => (v == null ? "—" : `${Number(v).toLocaleString("en-US")} nm`);

const SOURCE_BADGE = {
  forecast: ["bg-success-soft text-success", "Forecast"],
  seasonal: ["bg-warning-soft text-warning-strong", "Seasonal"],
  mixed: ["bg-sea-100 text-sea-700", "Mixed"],
};
const DATA_BADGE = {
  fresh: ["bg-sea-100 text-sea-700", "Fresh"],
  cached: ["bg-slate-100 text-slate-700", "Cached"],
  stale: ["bg-warning-soft text-warning-strong", "Older"],
  failed: ["bg-danger-soft text-danger", "No data"],
};
const ZONE_BADGE = {
  Piracy: "bg-risk-high-soft text-risk-high",
  Conflict: "bg-danger-soft text-danger",
  Storm: "bg-danger-soft text-danger",
  Restricted: "bg-danger-soft text-danger",
  Congestion: "bg-warning-soft text-warning-strong",
};

function Badge({ cls, children }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>{children}</span>;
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

export default function DataIngestion({ result }) {
  const { stats, coverage, corridor, setup, riskZones = [], closures = { nodes: [], edges: [] }, warnings = [] } = result;

  const corridorNodes = useMemo(
    () => result.nodes.filter((n) => n.inCorridor).sort((a, b) => a.distFromOriginNm - b.distFromOriginNm),
    [result]
  );
  const nameOf = (code) => result.nodes.find((n) => n.code === code)?.name || code;

  // Share of the voyage covered by real forecast
  const start = new Date(setup.departure).getTime();
  const end = new Date(coverage.voyageEndEstimate).getTime();
  const fcEnd = coverage.forecastUntil ? new Date(coverage.forecastUntil).getTime() : start;
  const forecastPct = end > start ? Math.max(0, Math.min(100, Math.round(((fcEnd - start) / (end - start)) * 100))) : 100;
  const voyageDays = Math.round((end - start) / 86400000);

  const zonesOnCorridor = riskZones.filter((z) => z.affectedNodes?.length);
  const noIssues = zonesOnCorridor.length === 0 && closures.nodes.length === 0 && closures.edges.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Summary tiles */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TbCircleCheck className="h-5 w-5 text-success" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-slate-900">Data collected</h2>
          </div>
          <span className="text-sm text-slate-500">Updated {fmtUTC(result.generatedAt)} UTC</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Corridor nodes", stats.total, "bg-sea-50 text-sea-900"],
            ["Fresh data", stats.fresh, "bg-sea-50 text-sea-900"],
            ["From cache", stats.cached, "bg-slate-50 text-slate-900"],
            [
              "Older / no data",
              stats.stale + stats.failed,
              stats.stale + stats.failed ? "bg-warning-soft text-warning-strong" : "bg-slate-50 text-slate-900",
            ],
          ].map(([label, value, cls]) => (
            <div key={label} className={cn("rounded-md px-4 py-3", cls)}>
              <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</p>
              <p className="mt-1 text-3xl font-bold">{value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Info cards */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Route corridor" icon={TbRoute}>
          <Row label="Route" value={`${nameOf(setup.origin)} → ${nameOf(setup.destination)}`} />
          <Row label="Vessel" value={`${setup.vessel.name} · ${setup.vessel.speedKnots} kn`} />
          <Row label="Shortest sea route" value={nm(corridor.shortestNm)} />
          <Row label={`Corridor limit (${corridor.detourRatio}×)`} value={nm(corridor.limitNm)} />
          <Row label="Departure" value={fmtDay(setup.departure)} />
          <Row label="Arrival (shortest route)" value={`${fmtDay(coverage.voyageEndEstimate)} · ~${voyageDays} days`} />
        </Card>

        <Card title="Forecast coverage" icon={TbClock}>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-warning-soft">
            <div className="h-full bg-sea-500" style={{ width: `${forecastPct}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-500">
            <span>Forecast {forecastPct}%</span>
            <span>Seasonal {100 - forecastPct}%</span>
          </div>
          <p className="mt-3 text-sm text-slate-700">
            {coverage.forecastUntil ? (
              <>
                Real forecast until <span className="font-semibold">{fmtUTC(coverage.forecastUntil)} UTC</span>.
              </>
            ) : (
              "Departure is beyond the forecast range."
            )}{" "}
            {coverage.beyondForecast > 0 &&
              `${coverage.beyondForecast} nodes use seasonal estimates. Live Monitoring replaces them with real forecasts as the voyage gets closer.`}
          </p>
        </Card>

        <Card title="Risk zones and closures" icon={TbMapPin}>
          {noIssues ? (
            <p className="text-sm text-slate-500">No active risk zones or closures on this corridor.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {zonesOnCorridor.map((z) => (
                <li key={z._id || z.name} className="flex items-start justify-between gap-2 rounded-md border border-slate-200 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{z.name}</p>
                    <p className="text-xs text-slate-500">{z.affectedNodes.length} corridor nodes inside</p>
                  </div>
                  <Badge cls={ZONE_BADGE[z.type] || "bg-slate-100 text-slate-700"}>
                    {z.type} · {z.severity}
                  </Badge>
                </li>
              ))}
              {closures.nodes.map((c) => (
                <li key={c.code} className="flex items-center gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                  <TbLock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {c.name} closed{c.reason ? `: ${c.reason}` : ""}
                </li>
              ))}
              {closures.edges.map((c) => (
                <li key={`${c.from}-${c.to}`} className="flex items-center gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                  <TbLock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {c.name || `${c.from} → ${c.to}`} closed{c.reason ? `: ${c.reason}` : ""}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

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

      {/* Weather at arrival */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">Weather at arrival</h3>
          <p className="mt-0.5 text-sm text-slate-500">
            Every node in the corridor, when the ship is expected there, and the conditions at that time. Times are UTC.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                {["Node", "Arrive ~", "From origin", "Waves", "Wind", "Source", "Data"].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 first:pl-6 last:pr-6">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {corridorNodes.map((n) => {
                const w = n.weatherAtEta;
                const [srcCls, srcLabel] = w ? SOURCE_BADGE[w.source] || SOURCE_BADGE.forecast : ["bg-slate-100 text-slate-500", "None"];
                const [dCls, dLabel] = DATA_BADGE[n.dataStatus] || DATA_BADGE.failed;
                const zone = riskZones.find((z) => z.affectedNodes?.includes(n.code));
                return (
                  <tr key={n.code} className="transition-colors hover:bg-sea-50">
                    <td className="py-3 pl-6 pr-4">
                      <p className="font-medium text-slate-900">{n.name}</p>
                      <p className="text-xs text-slate-500">
                        {n.code}
                        {n.type === "chokepoint" ? " · chokepoint" : ""}
                        {n.onShortestPath ? " · shortest route" : ""}
                        {zone ? ` · in ${zone.name}` : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{fmtUTC(n.eta)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{nm(n.distFromOriginNm)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{w?.waveHeightM != null ? `${w.waveHeightM} m` : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{w?.windSpeedKn != null ? `${w.windSpeedKn} kn` : "—"}</td>
                    <td className="px-4 py-3">
                      <Badge cls={srcCls}>{srcLabel}</Badge>
                    </td>
                    <td className="py-3 pl-4 pr-6">
                      <Badge cls={dCls}>{dLabel}</Badge>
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