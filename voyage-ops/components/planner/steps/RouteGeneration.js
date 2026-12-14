"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
    TbAlertTriangle,
    TbBolt,
    TbShieldCheck,
    TbCurrencyDollar,
    TbStarFilled,
    TbClock,
    TbRoute,
    TbCalendarCheck,
    TbCalendarX,
    TbCheck,
    TbInfoCircle,
} from "react-icons/tb";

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
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
const nm = (v) => `${Number(v).toLocaleString("en-US")} nm`;
const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1000).toLocaleString("en-US")}K`);

// One colour per route type (first label wins when routes are merged)
const ROUTE_STYLE = {
    Fastest: { stroke: "stroke-sea-600", dot: "bg-sea-600", chip: "bg-sea-100 text-sea-700", Icon: TbBolt },
    Safest: { stroke: "stroke-success", dot: "bg-success", chip: "bg-success-soft text-success", Icon: TbShieldCheck },
    Cheapest: { stroke: "stroke-warning", dot: "bg-warning", chip: "bg-warning-soft text-warning-strong", Icon: TbCurrencyDollar },
};

const STATUS_BADGE = {
    nogo: ["bg-danger-soft text-danger", "No-go"],
    avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
    caution: ["bg-warning-soft text-warning-strong", "Caution"],
    clear: ["bg-success-soft text-success", "Clear"],
};

function Badge({ cls, children }) {
    return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>{children}</span>;
}

function LabelChips({ labels }) {
    return (
        <div className="flex flex-wrap gap-1.5">
            {labels.map((l) => {
                const s = ROUTE_STYLE[l];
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

function Metric({ label, value }) {
    return (
        <div>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-sm font-semibold text-slate-900">{value}</p>
        </div>
    );
}

export default function RouteGeneration({ result }) {
    const { options = [], recommendation, setup, riskZones = [], warnings = [] } = result;
    const [selectedId, setSelectedId] = useState(recommendation?.id || options[0]?.id);
    const selected = options.find((o) => o.id === selectedId) || options[0];

    // Map: nodes on the selected route coloured by status; lanes faded so routes stand out
    const mapNodes = useMemo(
        () =>
            result.nodes.map((n) =>
                selected?.nodeStatus[n.code] ? { ...n, riskStatus: selected.nodeStatus[n.code] } : { ...n, riskStatus: undefined }
            ),
        [result.nodes, selected]
    );
    const mapEdges = useMemo(() => result.edges.map((e) => ({ ...e, inCorridor: false })), [result.edges]);
    const mapRoutes = useMemo(
        () =>
            [...options]
                .sort((a) => (a.id === selected?.id ? 1 : -1)) // selected drawn last (on top)
                .map((o) => ({
                    key: o.id,
                    path: o.path,
                    className: ROUTE_STYLE[o.labels[0]].stroke,
                    weight: o.id === selected?.id ? 6 : 4,
                    faded: o.id !== selected?.id,
                    label: `${o.labels.join(" & ")} · ${nm(o.distanceNm)} · ${o.days} days`,
                    onClick: () => setSelectedId(o.id),
                })),
        [options, selected]
    );

    const rows = [
        ["Distance", (o) => nm(o.distanceNm)],
        ["Duration", (o) => `${o.days} days`],
        ["ETA (UTC)", (o) => fmtUTC(o.eta)],
        ["Canal queue / transit wait", (o) => `${o.waitHours} h`],
        ["Fuel", (o) => `${o.fuelTons.toLocaleString("en-US")} t`],
        ["Fuel cost", (o) => usd(o.fuelCostUsd)],
        ["Canal tolls", (o) => (o.tollUsd ? usd(o.tollUsd) : "—")],
        ["Est. total cost", (o) => usd(o.estimatedCostUsd)],
        ["Canals", (o) => (o.canalsUsed.length ? o.canalsUsed.join(", ") : "None")],
        ["Piracy / risk zones", (o) => (o.zonesCrossed.length ? o.zonesCrossed.join(", ") : "None")],
        ["Avoid / Caution points", (o) => `${o.flags.avoid} / ${o.flags.caution}`],
        ["Deadline", (o) => (o.meetsDeadline == null ? "No deadline" : o.meetsDeadline ? "On time" : "Late")],
    ];

    return (
        <div className="flex flex-col gap-6">
            {/* Recommendation */}
            {recommendation && (
                <div className="flex items-start gap-2 rounded-md border-l-4 border-sea-500 bg-sea-50 px-4 py-3 text-sm text-sea-800">
                    <TbStarFilled className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                        <span className="font-semibold">Recommended: {recommendation.mode}.</span> {recommendation.reason}
                    </span>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Map */}
                <div className="flex flex-col gap-3 lg:col-span-2">
                    <div className="h-[460px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:h-[540px]">
                        <RouteMap nodes={mapNodes} edges={mapEdges} zones={riskZones} routes={mapRoutes} colorBy="status" />
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-md border border-slate-200 bg-white px-4 py-3">
                        {Object.entries(ROUTE_STYLE).map(([k, s]) => (
                            <span key={k} className="flex items-center gap-1.5 text-xs text-slate-600">
                                <span className={cn("block h-1 w-5 rounded-full", s.dot)} /> {k}
                            </span>
                        ))}
                        <span className="text-xs text-slate-500">Click a route or card to select it. Points on the selected route show their status.</span>
                    </div>
                </div>

                {/* Route cards */}
                <aside className="flex flex-col gap-4">
                    {options.map((o) => {
                        const active = o.id === selected?.id;
                        return (
                            <button
                                key={o.id}
                                type="button"
                                onClick={() => setSelectedId(o.id)}
                                aria-pressed={active}
                                className={cn(
                                    "w-full cursor-pointer rounded-xl border bg-white p-6 text-left shadow-sm transition",
                                    active ? "border-sea-500 ring-4 ring-sea-500/10" : "border-slate-200 hover:border-sea-200"
                                )}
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

                                {o.fallback && (
                                    <p className="mt-2 text-xs font-medium text-risk-high">Least-risk route: no fully safe option exists</p>
                                )}

                                <div className="mt-4 grid grid-cols-2 gap-3">
                                    <Metric label="Distance" value={nm(o.distanceNm)} />
                                    <Metric label="Duration" value={`${o.days} days`} />
                                    <Metric label="ETA" value={fmtDay(o.eta)} />
                                    <Metric label="Est. cost" value={usd(o.estimatedCostUsd)} />
                                </div>

                                <div className="mt-4 flex flex-wrap gap-1.5">
                                    <Badge cls="bg-slate-100 text-slate-700">
                                        <TbRoute className="h-3.5 w-3.5" aria-hidden="true" />
                                        {o.canalsUsed.length ? `Via ${o.canalsUsed.join(", ")}` : "No canals"}
                                    </Badge>
                                    {o.flags.avoid > 0 && <Badge cls={STATUS_BADGE.avoid[0]}>{o.flags.avoid} Avoid</Badge>}
                                    {o.flags.caution > 0 && <Badge cls={STATUS_BADGE.caution[0]}>{o.flags.caution} Caution</Badge>}
                                    {o.flags.avoid === 0 && o.flags.caution === 0 && (
                                        <Badge cls={STATUS_BADGE.clear[0]}>
                                            <TbCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                            All clear
                                        </Badge>
                                    )}
                                    {o.meetsDeadline === true && (
                                        <Badge cls="bg-success-soft text-success">
                                            <TbCalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                            On time
                                        </Badge>
                                    )}
                                    {o.meetsDeadline === false && (
                                        <Badge cls="bg-danger-soft text-danger">
                                            <TbCalendarX className="h-3.5 w-3.5" aria-hidden="true" />
                                            Late
                                        </Badge>
                                    )}
                                </div>
                            </button>
                        );
                    })}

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

            {/* Comparison table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-6 py-4">
                    <h3 className="text-lg font-semibold text-slate-900">Compare routes</h3>
                    <p className="mt-0.5 text-sm text-slate-500">
                        {setup.vessel.name} at {setup.vessel.speedKnots} kn, fuel ${setup.fuelPriceUsdPerTon}/t. Est. cost includes fuel, vessel time, tolls and port costs; the full breakdown is in the next step.
                    </p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left">
                                <th className="py-2.5 pl-6 pr-4 text-xs font-semibold uppercase tracking-wide text-slate-500"> </th>
                                {options.map((o) => (
                                    <th key={o.id} className={cn("px-4 py-2.5 last:pr-6", o.id === selected?.id && "bg-sea-50")}>
                                        <LabelChips labels={o.labels} />
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map(([label, get]) => (
                                <tr key={label}>
                                    <td className="whitespace-nowrap py-3 pl-6 pr-4 text-slate-500">{label}</td>
                                    {options.map((o) => (
                                        <td key={o.id} className={cn("px-4 py-3 font-medium text-slate-900 last:pr-6", o.id === selected?.id && "bg-sea-50")}>
                                            {get(o)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Points to watch on the selected route */}
            {selected && (
                <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
                        <div>
                            <h3 className="text-lg font-semibold text-slate-900">Points to watch</h3>
                            <p className="mt-0.5 text-sm text-slate-500">On the {selected.labels.join(" & ")} route, checked at the times this route reaches them (UTC).</p>
                        </div>
                        <LabelChips labels={selected.labels} />
                    </div>
                    {selected.pointsToWatch.length === 0 ? (
                        <p className="flex items-center justify-center gap-2 px-6 py-8 text-sm text-slate-500">
                            <TbCheck className="h-4 w-4 text-success" aria-hidden="true" />
                            Nothing flagged on this route.
                        </p>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {selected.pointsToWatch.map((p) => {
                                const [cls, label] = STATUS_BADGE[p.status] || STATUS_BADGE.caution;
                                return (
                                    <li key={`${p.kind}-${p.id}`} className="flex flex-wrap items-start justify-between gap-4 px-6 py-3">
                                        <div className="min-w-0">
                                            <p className="font-medium text-slate-900">
                                                {p.name}
                                                <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-slate-500">
                                                    <TbClock className="h-3.5 w-3.5" aria-hidden="true" />
                                                    {p.kind === "lane" ? "Lane" : fmtUTC(p.eta)}
                                                </span>
                                            </p>
                                            <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                                                {p.reasons.map((r) => (
                                                    <li key={r}>{r}</li>
                                                ))}
                                            </ul>
                                        </div>
                                        <Badge cls={cls}>{label}</Badge>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            )}

            <p className="flex items-start gap-2 text-xs text-slate-500">
                <TbInfoCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Distances use the simplified sea network, and costs use the vessel's fuel rate and your fuel price. Canal tolls are demo values.
            </p>
        </div>
    );
}