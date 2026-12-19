"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { TbPlayerPlay, TbAlertTriangle, TbArrowRight, TbSearch } from "react-icons/tb";
import { cn, fmtDay, usdShort } from "@/lib/format";

const AreaPicker = dynamic(() => import("@/components/admin/AreaPicker"), { ssr: false, loading: () => <div className="h-80 animate-pulse rounded-lg bg-sea-50" /> });
const ReviewMap = dynamic(() => import("@/components/admin/ReviewMap"), { ssr: false, loading: () => <div className="h-96 animate-pulse rounded-xl bg-sea-50" /> });

const LABELS = ["Fastest", "Safest", "Cheapest"];
const CHIP = { Fastest: "bg-sea-100 text-sea-700", Safest: "bg-success-soft text-success", Cheapest: "bg-warning-soft text-warning-strong" };
const ZONE_COLOR = { Storm: "#1d6fa5", Conflict: "#dc2626", Piracy: "#ea580c" };
const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20";

const signed = (n, fmt) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`);
const days = (h) => (h != null ? `${(h / 24).toFixed(1)} d` : "—");

function Card({ title, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            <div className="mt-4">{children}</div>
        </section>
    );
}

function ResultCard({ title, res, tone }) {
    const o = res.recommended;
    return (
        <div className={cn("rounded-xl border-2 bg-white p-5", tone)}>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
            {!o ? (
                <p className="mt-3 flex items-start gap-2 text-sm font-semibold text-danger">
                    <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {res.blocked || "No route possible."}
                </p>
            ) : (
                <>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {o.labels.map((l) => (
                            <span key={l} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[l])}>{l}</span>
                        ))}
                        <span className="text-sm text-slate-600">{o.canalsUsed?.length ? `via ${o.canalsUsed.join(", ")}` : "no canals"}</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                        <p><span className="block text-xs text-slate-500">Days</span><span className="font-semibold">{days(o.durationHours)}</span></p>
                        <p><span className="block text-xs text-slate-500">Cost</span><span className="font-semibold">{usdShort(o.totalCostUsd)}</span></p>
                        <p><span className="block text-xs text-slate-500">At berth</span><span className="font-semibold">{fmtDay(o.berthEta)}</span></p>
                        <p><span className="block text-xs text-slate-500">CO₂</span><span className="font-semibold">{Math.round(o.co2Tons || 0).toLocaleString("en-US")} t</span></p>
                    </div>
                    {o.meetsDeadline === false && <p className="mt-2 text-xs font-semibold text-danger">Misses the deadline</p>}
                </>
            )}
        </div>
    );
}

export default function SimulatorPage() {
    const [opts, setOpts] = useState(null);
    const [mode, setMode] = useState("voyage");
    const [voyageId, setVoyageId] = useState("");
    const [trip, setTrip] = useState({ vessel: "", origin: "", destination: "", departureDate: "", fuelPriceUsdPerTon: 600 });
    const [todayStr, setTodayStr] = useState("");

    const [useClose, setUseClose] = useState(true);
    const [closed, setClosed] = useState([]);
    const [search, setSearch] = useState("");
    const [useZone, setUseZone] = useState(false);
    const [zoneType, setZoneType] = useState("Storm");
    const [box, setBox] = useState(null);
    const [useFuel, setUseFuel] = useState(false);
    const [fuelPct, setFuelPct] = useState(20);
    const [useDelay, setUseDelay] = useState(false);
    const [delayDays, setDelayDays] = useState(5);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    useEffect(() => {
        const t = new Date().toISOString().slice(0, 10);
        setTodayStr(t);
        setTrip((x) => (x.departureDate ? x : { ...x, departureDate: t }));
        fetch("/api/simulator")
            .then((r) => r.json())
            .then((d) => {
                setOpts(d);
                if (d.voyages?.[0]) setVoyageId(d.voyages[0]._id);
                else setMode("trip");
            })
            .catch(() => setError("Couldn't load the simulator"));
    }, []);

    const closable = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (opts?.closable || []).filter((c) => !q || c.name.toLowerCase().includes(q));
    }, [opts, search]);
    const toggle = (key) => setClosed((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]));

    const run = async () => {
        setBusy(true);
        setError("");
        setResult(null);
        const picked = (opts?.closable || []).filter((c) => useClose && closed.includes(c.key));
        const scenario = {
            closeLanes: picked.filter((c) => c.kind === "lane").map((c) => ({ from: c.from, to: c.to })),
            closeNodes: picked.filter((c) => c.kind === "node").map((c) => c.code),
            zone: useZone && box ? { type: zoneType, box } : null,
            fuelPct: useFuel ? Number(fuelPct) : 0,
            delayDays: useDelay ? Number(delayDays) : 0,
        };
        try {
            const res = await fetch("/api/simulator", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(mode === "voyage" ? { voyageId, scenario } : { trip, scenario }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || "Simulation failed");
            setResult({ ...d, scenario, box: useZone ? box : null, zoneType });
        } catch (e) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };

    /* Summary sentence */
    const summary = useMemo(() => {
        if (!result) return "";
        const what = [];
        const names = (opts?.closable || []).filter((c) => result.scenario.closeLanes.some((l) => c.from === l.from && c.to === l.to) || result.scenario.closeNodes.includes(c.code)).map((c) => c.name);
        if (names.length) what.push(`closing ${names.join(", ")}`);
        if (result.scenario.zone) what.push(`a ${result.scenario.zone.type.toLowerCase()} area`);
        if (result.scenario.fuelPct) what.push(`fuel ${result.scenario.fuelPct > 0 ? "+" : ""}${result.scenario.fuelPct}%`);
        if (result.scenario.delayDays) what.push(`a ${result.scenario.delayDays}-day delay`);
        const label = what.join(" + ") || "This scenario";
        if (!result.whatIf.recommended) return `${label[0].toUpperCase()}${label.slice(1)} leaves no possible route.`;
        const d = result.diff;
        return `${label[0].toUpperCase()}${label.slice(1)}: ${signed(d.days, (x) => `${x.toFixed(1)} days`)} at sea, ${signed(d.costUsd, usdShort)}, ${signed(d.co2Tons, (x) => `${Math.round(x).toLocaleString("en-US")} t CO₂`)}.`;
    }, [result, opts]);

    const byLabel = (res, l) => res.options.find((o) => o.labels.includes(l));

    if (!opts && !error) return <div className="h-96 animate-pulse rounded-xl bg-white" />;

    return (
        <div className="flex flex-col gap-6">
            <div>
                <h1 className="text-2xl font-bold text-sea-900">What-if Simulator</h1>
                <p className="mt-1 text-base text-slate-500">Test a disruption before it happens. Nothing here is saved or changes real routes.</p>
            </div>

            {/* ① Start from */}
            <Card title="① Start from">
                <div className="flex flex-wrap gap-4 text-sm">
                    {[
                        ["voyage", "One of my voyages"],
                        ["trip", "A new trip"],
                    ].map(([k, label]) => (
                        <label key={k} className="flex cursor-pointer items-center gap-2">
                            <input type="radio" checked={mode === k} onChange={() => setMode(k)} className="h-4 w-4 accent-sea-500" disabled={k === "voyage" && !opts?.voyages?.length} />
                            {label}
                        </label>
                    ))}
                </div>
                {mode === "voyage" ? (
                    <select value={voyageId} onChange={(e) => setVoyageId(e.target.value)} className={cn(input, "mt-3 cursor-pointer sm:w-96")}>
                        {(opts?.voyages || []).map((v) => (
                            <option key={v._id} value={v._id}>
                                {v.voyageNo} · {v.route} ({v.status})
                            </option>
                        ))}
                    </select>
                ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-5">
                        <label className="block text-sm">
                            Vessel
                            <select value={trip.vessel} onChange={(e) => setTrip({ ...trip, vessel: e.target.value })} className={cn(input, "cursor-pointer")}>
                                <option value="">Choose…</option>
                                {(opts?.vessels || []).map((v) => (
                                    <option key={v._id} value={v._id}>{v.name}</option>
                                ))}
                            </select>
                        </label>
                        {[
                            ["origin", "From"],
                            ["destination", "To"],
                        ].map(([k, label]) => (
                            <label key={k} className="block text-sm">
                                {label}
                                <select value={trip[k]} onChange={(e) => setTrip({ ...trip, [k]: e.target.value })} className={cn(input, "cursor-pointer")}>
                                    <option value="">Choose…</option>
                                    {(opts?.ports || []).map((p) => (
                                        <option key={p.code} value={p.code}>{p.name}</option>
                                    ))}
                                </select>
                            </label>
                        ))}
                        <label className="block text-sm">
                            Departure
                            <input type="date" min={todayStr} value={trip.departureDate} onChange={(e) => setTrip({ ...trip, departureDate: e.target.value })} className={input} />
                        </label>
                        <label className="block text-sm">
                            Fuel $/t
                            <input type="number" value={trip.fuelPriceUsdPerTon} onChange={(e) => setTrip({ ...trip, fuelPriceUsdPerTon: e.target.value })} className={input} />
                        </label>
                    </div>
                )}
            </Card>

            {/* ② What if */}
            <Card title="② What if…">
                <div className="flex flex-col gap-5">
                    {/* Close */}
                    <div>
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                            <input type="checkbox" checked={useClose} onChange={(e) => setUseClose(e.target.checked)} className="h-4 w-4 accent-sea-500" />
                            Close a canal, strait or port
                        </label>
                        {useClose && (
                            <div className="mt-2 rounded-lg border border-slate-200 sm:w-[28rem]">
                                <label className="relative block border-b border-slate-200">
                                    <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-full rounded-t-lg py-2 pl-9 pr-3 text-sm outline-none" />
                                </label>
                                <div className="max-h-48 overflow-y-auto p-2">
                                    {["Canals & straits", "Chokepoints", "Ports"].map((g) => {
                                        const items = closable.filter((c) => c.group === g);
                                        return items.length ? (
                                            <div key={g} className="mb-1">
                                                <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{g}</p>
                                                {items.map((c) => (
                                                    <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-sea-50">
                                                        <input type="checkbox" checked={closed.includes(c.key)} onChange={() => toggle(c.key)} className="h-4 w-4 accent-sea-500" />
                                                        {c.name}
                                                    </label>
                                                ))}
                                            </div>
                                        ) : null;
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Risk area */}
                    <div>
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                            <input type="checkbox" checked={useZone} onChange={(e) => setUseZone(e.target.checked)} className="h-4 w-4 accent-sea-500" />
                            Add a risk area
                        </label>
                        {useZone && (
                            <div className="mt-2">
                                <div className="mb-2 flex gap-2">
                                    {["Storm", "Conflict", "Piracy"].map((t) => (
                                        <button key={t} type="button" onClick={() => setZoneType(t)} className={cn("cursor-pointer rounded-full border px-3 py-1 text-sm font-semibold", zoneType === t ? "border-sea-500 bg-sea-500 text-white" : "border-slate-200 bg-white text-slate-600")}>
                                            {t}
                                        </button>
                                    ))}
                                </div>
                                <AreaPicker value={box} onChange={setBox} points={opts?.points || []} color={ZONE_COLOR[zoneType]} />
                            </div>
                        )}
                    </div>

                    {/* Fuel + delay */}
                    <div className="flex flex-wrap gap-6">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                            <input type="checkbox" checked={useFuel} onChange={(e) => setUseFuel(e.target.checked)} className="h-4 w-4 accent-sea-500" />
                            Fuel price change
                            <input type="number" value={fuelPct} onChange={(e) => setFuelPct(e.target.value)} disabled={!useFuel} className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-50" /> %
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
                            <input type="checkbox" checked={useDelay} onChange={(e) => setUseDelay(e.target.checked)} className="h-4 w-4 accent-sea-500" />
                            Delay departure
                            <input type="number" min={0} max={30} value={delayDays} onChange={(e) => setDelayDays(e.target.value)} disabled={!useDelay} className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-50" /> days
                        </label>
                    </div>

                    <button
                        type="button"
                        onClick={run}
                        disabled={busy}
                        className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60"
                    >
                        {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <TbPlayerPlay className="h-4 w-4" aria-hidden="true" />}
                        {busy ? "Running today + what-if… (up to 2 minutes)" : "Run simulation"}
                    </button>
                </div>
            </Card>

            {error && (
                <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
                    <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
                </div>
            )}

            {/* ③ Results */}
            {result && (
                <>
                    <div className="rounded-xl bg-sea-900 px-6 py-5 text-white shadow-sm">
                        <p className="text-xs font-bold uppercase tracking-wide text-sea-300">Result</p>
                        <p className="mt-1 text-lg font-semibold">{summary}</p>
                        {result.whatIf.recommended && result.baseline.recommended && (
                            <p className="mt-1 text-sm text-sea-200">
                                Arrives {fmtDay(result.whatIf.recommended.berthEta)} instead of {fmtDay(result.baseline.recommended.berthEta)}
                            </p>
                        )}
                    </div>

                    <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
                        <ResultCard title="Today" res={result.baseline} tone="border-sea-200" />
                        <TbArrowRight className="mx-auto hidden h-6 w-6 text-slate-400 md:block" aria-hidden="true" />
                        <ResultCard title="What-if" res={result.whatIf} tone="border-danger/40" />
                    </div>

                    <Card title="Map">
                        <ReviewMap
                            routes={[
                                { key: "today", coords: result.baseline.coords, color: "#1d6fa5", chosen: false, label: "Today" },
                                { key: "whatif", coords: result.whatIf.coords, color: "#dc2626", chosen: true, label: "What-if" },
                            ].filter((r) => r.coords.length > 1)}
                            polygons={
                                result.box
                                    ? [{ key: "zone", color: ZONE_COLOR[result.zoneType], label: `What-if ${result.zoneType}`, coords: [[result.box.south, result.box.west], [result.box.south, result.box.east], [result.box.north, result.box.east], [result.box.north, result.box.west]] }]
                                    : []
                            }
                        />
                        <p className="mt-2 text-xs text-slate-500">Dashed blue = today's recommended route. Red = what-if recommended route.</p>
                    </Card>

                    <Card title="All options">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[36rem] text-left text-sm">
                                <thead className="text-xs uppercase tracking-wide text-slate-500">
                                    <tr>
                                        <th className="py-2">Route</th>
                                        <th className="py-2">Today</th>
                                        <th className="py-2">What-if</th>
                                        <th className="py-2">Change</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {LABELS.map((l) => {
                                        const a = byLabel(result.baseline, l);
                                        const b = byLabel(result.whatIf, l);
                                        return (
                                            <tr key={l}>
                                                <td className="py-2.5">
                                                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[l])}>{l}</span>
                                                </td>
                                                <td className="py-2.5">{a ? `${days(a.durationHours)} · ${usdShort(a.totalCostUsd)}` : "—"}</td>
                                                <td className="py-2.5">{b ? `${days(b.durationHours)} · ${usdShort(b.totalCostUsd)}` : <span className="text-danger">Not possible</span>}</td>
                                                <td className="py-2.5 font-semibold">
                                                    {a && b ? `${signed((b.durationHours - a.durationHours) / 24, (x) => `${x.toFixed(1)} d`)} · ${signed(b.totalCostUsd - a.totalCostUsd, usdShort)}` : "—"}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {[...(result.baseline.warnings || []), ...(result.whatIf.warnings || [])].length > 0 && (
                            <ul className="mt-4 list-disc pl-5 text-xs text-slate-500">
                                {[...new Set([...(result.baseline.warnings || []), ...(result.whatIf.warnings || [])])].map((w) => (
                                    <li key={w}>{w}</li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </>
            )}
        </div>
    );
}