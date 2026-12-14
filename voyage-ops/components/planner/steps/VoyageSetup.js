"use client";
import {
  TbShip,
  TbRoute,
  TbCalendar,
  TbPackage,
  TbAdjustmentsHorizontal,
  TbArrowsExchange,
  TbScale,
  TbClock,
  TbCurrencyDollar,
  TbShieldCheck,
  TbCheck,
  TbInfoCircle,
  TbAlertTriangle,
} from "react-icons/tb";

const cn = (...c) => c.filter(Boolean).join(" ");

export const EMPTY_SETUP = {
  title: "",
  vessel: "",
  origin: "",
  destination: "",
  departureDate: "",
  deadline: "",
  cargoType: "",
  quantityTons: "",
  priority: "Balanced",
  fuelPriceUsdPerTon: 600,
};

const CARGO_TYPES = ["Containers", "Steel", "Crude oil", "Refined products", "LNG", "Grain", "Coal", "Iron ore", "General cargo"];

const PRIORITIES = [
  { value: "Balanced", label: "Balanced", desc: "Mix of time, cost and risk", Icon: TbScale },
  { value: "Time", label: "Fastest", desc: "Arrive as early as possible", Icon: TbClock },
  { value: "Cost", label: "Cheapest", desc: "Lowest fuel and toll cost", Icon: TbCurrencyDollar },
  { value: "Safety", label: "Safest", desc: "Avoid high-risk areas", Icon: TbShieldCheck },
];

/* ---------- Helpers ---------- */
export const todayStr = () => {
  // Safe default fallback for the server-side environment
  if (typeof window === "undefined") {
    return "1970-01-01"; 
  }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const fmtNum = (n) => (n == null || n === "" ? "—" : Number(n).toLocaleString("en-US"));
const fmtDate = (s) =>
  s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export function validateSetup(f, vessels = [], ports = []) {
  const e = {};
  const vessel = vessels.find((v) => v._id === f.vessel);

  if (!f.vessel) e.vessel = "Select a vessel";
  else if (!vessel) e.vessel = "This vessel is no longer available";
  else if (vessel.status && vessel.status !== "Available") e.vessel = `This vessel is ${vessel.status}. Pick an available vessel.`;

  const closed = (code) => ports.find((p) => p.code === code)?.status === "closed";
  if (!f.origin) e.origin = "Select an origin port";
  else if (closed(f.origin)) e.origin = "This port is closed right now";

  if (!f.destination) e.destination = "Select a destination port";
  else if (f.destination === f.origin) e.destination = "Destination must be different from origin";
  else if (closed(f.destination)) e.destination = "This port is closed right now";

  if (!f.departureDate) e.departureDate = "Choose a departure date";
  else if (f.departureDate < todayStr()) e.departureDate = "Departure can't be in the past";

  if (f.deadline && f.departureDate && f.deadline <= f.departureDate) e.deadline = "Deadline must be after departure";

  if (f.quantityTons !== "" && f.quantityTons != null) {
    const q = Number(f.quantityTons);
    if (!(q > 0)) e.quantityTons = "Enter a quantity above 0";
    else if (vessel?.dwt && q > vessel.dwt) e.quantityTons = `More than this vessel's capacity (${fmtNum(vessel.dwt)} t)`;
  }

  if (!(Number(f.fuelPriceUsdPerTon) > 0)) e.fuelPriceUsdPerTon = "Enter a fuel price above 0";

  return e;
}

const inputCls = (error) =>
  cn(
    "w-full rounded-md border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400",
    "transition focus:outline-none focus:ring-4 disabled:bg-slate-100 disabled:text-slate-500",
    error ? "border-danger focus:border-danger focus:ring-danger/20" : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20"
  );

/* ---------- Small layout pieces ---------- */
function Section({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
        <span className="grid h-9 w-9 place-items-center rounded-md bg-sea-100 text-sea-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

function Field({ label, htmlFor, required, error, hint, children, className }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children}
      {error ? <span className="text-xs text-danger">{error}</span> : hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

function SummaryRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-medium text-slate-900">{value || "—"}</dd>
    </div>
  );
}

/* ---------- Main component ---------- */
export default function VoyageSetup({ value, onChange, errors = {}, vessels = [], ports = [], loading = false, disabled = false, today, }) {
  const f = value;
  const set = (name) => (e) => onChange(name, e.target.value);
  const vessel = vessels.find((v) => v._id === f.vessel);
  const portName = (code) => ports.find((p) => p.code === code)?.name || "";
  const isOff = disabled || loading;
  

  const checks = [
    { ok: !!f.vessel && !errors.vessel, label: "Vessel selected" },
    { ok: !!f.origin && !!f.destination && f.origin !== f.destination, label: "Origin and destination set" },
    { ok: !!f.departureDate && !errors.departureDate, label: "Departure date set" },
  ];

  const swapPorts = () => {
    const o = f.origin;
    onChange("origin", f.destination);
    onChange("destination", o);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Form */}
      <div className="flex flex-col gap-6 lg:col-span-2">
        {/* Empty-data warnings */}
        {!loading && vessels.length === 0 && (
          <div className="flex items-start gap-2 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
            <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            No vessels found. Ask an Admin to add vessels in Master Data.
          </div>
        )}
        {!loading && ports.length === 0 && (
          <div className="flex items-start gap-2 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
            <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            No ports found. Ask an Admin to add port nodes in Master Data.
          </div>
        )}

        {/* Vessel */}
        <Section icon={TbShip} title="Vessel" subtitle="Speed and fuel use drive cost and ETA.">
          <div className="flex flex-col gap-4">
            <Field label="Voyage title" htmlFor="title" hint="Optional. Helps you find this voyage later.">
              <input
                id="title"
                value={f.title}
                onChange={set("title")}
                disabled={isOff}
                placeholder="Mumbai to Rotterdam, steel coils"
                className={inputCls(false)}
              />
            </Field>

            <Field label="Vessel" htmlFor="vessel" required error={errors.vessel}>
              <select id="vessel" value={f.vessel} onChange={set("vessel")} disabled={isOff} className={inputCls(errors.vessel)}>
                <option value="">{loading ? "Loading vessels…" : "Select a vessel"}</option>
                {vessels.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name} · {v.type} · {v.speedKnots} kn{v.status && v.status !== "Available" ? ` (${v.status})` : ""}
                  </option>
                ))}
              </select>
            </Field>

            {vessel && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["Capacity", `${fmtNum(vessel.dwt)} t`],
                  ["Draft", vessel.draftM ? `${vessel.draftM} m` : "—"],
                  ["Speed", `${vessel.speedKnots} kn`],
                  ["Fuel / day", `${vessel.fuelPerDayTons} t`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md bg-sea-50 px-3 py-2">
                    <p className="text-xs text-slate-500">{k}</p>
                    <p className="text-sm font-semibold text-sea-900">{v}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        {/* Route */}
        <Section icon={TbRoute} title="Route" subtitle="Where the voyage starts and ends.">
          <div className="grid items-start gap-4 md:grid-cols-[1fr_auto_1fr]">
            <Field label="Origin port" htmlFor="origin" required error={errors.origin}>
              <select id="origin" value={f.origin} onChange={set("origin")} disabled={isOff} className={inputCls(errors.origin)}>
                <option value="">{loading ? "Loading ports…" : "Select origin"}</option>
                {ports.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                    {p.country ? `, ${p.country}` : ""}
                    {p.status === "closed" ? " (closed)" : ""}
                  </option>
                ))}
              </select>
            </Field>

            <button
              type="button"
              onClick={swapPorts}
              disabled={isOff || (!f.origin && !f.destination)}
              aria-label="Swap origin and destination"
              className="mx-auto mt-0 grid h-10 w-10 cursor-pointer place-items-center rounded-md border border-sea-200 bg-white text-sea-700 transition-colors hover:bg-sea-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/20 disabled:cursor-not-allowed disabled:opacity-50 md:mt-7"
            >
              <TbArrowsExchange className="h-5 w-5" aria-hidden="true" />
            </button>

            <Field label="Destination port" htmlFor="destination" required error={errors.destination}>
              <select id="destination" value={f.destination} onChange={set("destination")} disabled={isOff} className={inputCls(errors.destination)}>
                <option value="">{loading ? "Loading ports…" : "Select destination"}</option>
                {ports.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                    {p.country ? `, ${p.country}` : ""}
                    {p.status === "closed" ? " (closed)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Section>

        {/* Schedule */}
        <Section icon={TbCalendar} title="Schedule" subtitle="Weather and risk are checked for these dates.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Departure date" htmlFor="departureDate" required error={errors.departureDate}>
              <input
                id="departureDate"
                type="date"
                min={today || undefined}
                value={f.departureDate}
                onChange={set("departureDate")}
                disabled={isOff}
                className={inputCls(errors.departureDate)}
              />
            </Field>
            <Field label="Delivery deadline" htmlFor="deadline" error={errors.deadline} hint="Optional. Used to flag late routes.">
              <input
                id="deadline"
                type="date"
                min={f.departureDate || today || undefined}
                value={f.deadline}
                onChange={set("deadline")}
                disabled={isOff}
                className={inputCls(errors.deadline)}
              />
            </Field>
          </div>
        </Section>

        {/* Cargo */}
        <Section icon={TbPackage} title="Cargo" subtitle="Optional, but it makes cost and deadline checks more accurate.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cargo type" htmlFor="cargoType">
              <select id="cargoType" value={f.cargoType} onChange={set("cargoType")} disabled={isOff} className={inputCls(false)}>
                <option value="">Select cargo type</option>
                {CARGO_TYPES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Quantity" htmlFor="quantityTons" error={errors.quantityTons} hint={vessel ? `Vessel capacity: ${fmtNum(vessel.dwt)} t` : undefined}>
              <div className="relative">
                <input
                  id="quantityTons"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={f.quantityTons}
                  onChange={set("quantityTons")}
                  disabled={isOff}
                  placeholder="25000"
                  className={cn(inputCls(errors.quantityTons), "pr-10")}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">t</span>
              </div>
            </Field>
          </div>
        </Section>

        {/* Preferences */}
        <Section icon={TbAdjustmentsHorizontal} title="Planning preferences" subtitle="All three routes are always generated. This sets which one is recommended.">
          <fieldset disabled={isOff}>
            <legend className="mb-2 text-sm font-medium text-slate-700">Priority</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {PRIORITIES.map(({ value: val, label, desc, Icon }) => {
                const selected = f.priority === val;
                return (
                  <label
                    key={val}
                    className={cn(
                      "flex cursor-pointer flex-col gap-1 rounded-md border p-3 transition",
                      selected ? "border-sea-500 bg-sea-50 ring-4 ring-sea-500/10" : "border-slate-200 hover:border-sea-200 hover:bg-sea-50"
                    )}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={val}
                      checked={selected}
                      onChange={() => onChange("priority", val)}
                      className="sr-only"
                    />
                    <span className={cn("flex items-center gap-2 text-sm font-semibold", selected ? "text-sea-700" : "text-slate-900")}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </span>
                    <span className="text-xs text-slate-500">{desc}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-4 max-w-xs">
            <Field label="Fuel price" htmlFor="fuelPrice" required error={errors.fuelPriceUsdPerTon} hint="Used to calculate fuel cost per route.">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
                <input
                  id="fuelPrice"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={f.fuelPriceUsdPerTon}
                  onChange={set("fuelPriceUsdPerTon")}
                  disabled={isOff}
                  className={cn(inputCls(errors.fuelPriceUsdPerTon), "pl-7 pr-12")}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">/ t</span>
              </div>
            </Field>
          </div>
        </Section>
      </div>

      {/* Summary panel */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Voyage summary</h2>
          <dl className="mt-2 divide-y divide-slate-100">
            <SummaryRow label="Vessel" value={vessel?.name} />
            <SummaryRow
              label="Route"
              value={f.origin || f.destination ? `${portName(f.origin) || "?"} → ${portName(f.destination) || "?"}` : ""}
            />
            <SummaryRow label="Departure" value={f.departureDate && fmtDate(f.departureDate)} />
            <SummaryRow label="Deadline" value={f.deadline && fmtDate(f.deadline)} />
            <SummaryRow
              label="Cargo"
              value={f.cargoType || f.quantityTons ? `${f.cargoType || "Cargo"}${f.quantityTons ? ` · ${fmtNum(f.quantityTons)} t` : ""}` : ""}
            />
            <SummaryRow label="Priority" value={PRIORITIES.find((p) => p.value === f.priority)?.label} />
          </dl>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Ready to run</p>
          <ul className="mt-2 flex flex-col gap-2">
            {checks.map((c) => (
              <li key={c.label} className={cn("flex items-center gap-2 text-sm", c.ok ? "text-slate-700" : "text-slate-400")}>
                <span
                  className={cn(
                    "grid h-5 w-5 shrink-0 place-items-center rounded-full",
                    c.ok ? "bg-success-soft text-success" : "border border-slate-300"
                  )}
                >
                  {c.ok && <TbCheck className="h-3 w-3" aria-hidden="true" />}
                </span>
                {c.label}
              </li>
            ))}
          </ul>

          <div className="mt-4 flex gap-2 rounded-md bg-sea-50 p-3 text-xs text-sea-800">
            <TbInfoCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="text-xs">
              Next, the system fetches weather and risk data for the route corridor and builds the Fastest, Safest and
              Cheapest routes. Nothing is saved until the analysis finishes.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}