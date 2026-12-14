"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { IconType } from "react-icons";
import {
  TbShip,
  TbSatellite,
  TbCloudStorm,
  TbClipboardCheck,
  TbChartLine,
  TbLeaf,
  TbPlugConnected,
  TbArrowRight,
  TbLogin,
  TbRoute,
  TbShieldCheck,
  TbScale,
  TbCircleCheck,
  TbUser,
  TbUserShield,
  TbCheck,
} from "react-icons/tb";

/* ---------- Types ---------- */
type Feature = { icon: IconType; title: string; text: string; status: "Live" | "Roadmap" };
type Step = { icon: IconType; title: string; text: string };
type Role = { icon: IconType; role: string; text: string; points: string[] };
type Port = { x: number; y: number; name: string };
type RouteStat = { label: string; days: string; cost: string; chip: string };
type CurrentUser = { name?: string; email?: string; role?: string } | null;

const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* status: "Live" = built in this app, "Roadmap" = planned. Change these as you build. */
const FEATURES: Feature[] = [
  {
    icon: TbSatellite,
    title: "Global Fleet Visibility & Satellite AIS Tracking",
    text: "See every vessel on one live map: position, speed, heading and ETA, refreshed from satellite and terrestrial AIS.",
    status: "Roadmap",
  },
  {
    icon: TbCloudStorm,
    title: "AI-Driven Weather Routing & Voyage Optimization",
    text: "Weather is checked at the time the ship will actually arrive at each point, and the app finds the Fastest, Safest and Cheapest routes within the vessel's wind and wave limits.",
    status: "Live",
  },
  {
    icon: TbClipboardCheck,
    title: "Automated Noon Reporting & Ship-to-Shore Data Validation",
    text: "Crews file noon reports in minutes. Speed, fuel and position are checked against the plan automatically, and anything unusual is flagged.",
    status: "Roadmap",
  },
  {
    icon: TbChartLine,
    title: "Commercial Voyage P&L & Real-Time Performance Analytics",
    text: "Fuel, vessel time, canal tolls and port costs for every route option. Compare cost per ton and deadline risk before you commit.",
    status: "Live",
  },
  {
    icon: TbLeaf,
    title: "CII Rating & EU ETS Environmental Compliance Tracking",
    text: "CO₂ is estimated for every route, so you can see the effect on the vessel's CII rating and EU ETS allowances before you sail.",
    status: "Roadmap",
  },
  {
    icon: TbPlugConnected,
    title: "Unified Shore-to-Ship Collaboration Hub & API Integrations",
    text: "Planners submit, Admins approve, and everyone gets alerts, with a full audit trail. APIs connect it to your existing systems.",
    status: "Live",
  },
];

const STEPS: Step[] = [
  { icon: TbRoute, title: "Plan", text: "Pick the vessel, ports, departure date and cargo." },
  { icon: TbShieldCheck, title: "Assess risk", text: "Weather at arrival time, piracy, conflict and closures are checked node by node." },
  { icon: TbScale, title: "Compare & decide", text: "Fastest, Safest and Cheapest routes side by side, with cost, ETA and CO₂." },
  { icon: TbCircleCheck, title: "Approve & sail", text: "Submit with your reasoning. The Admin approves, and the voyage goes live." },
];

const STATS: [string, string][] = [
  ["6,422 nm", "Mumbai → Rotterdam via Suez"],
  ["1.78×", "Distance of the Cape detour"],
  ["16 days", "Wind forecast horizon"],
  ["3 routes", "Fastest · Safest · Cheapest"],
];

const ROLES: Role[] = [
  {
    icon: TbUser,
    role: "Planner",
    text: "Drafts voyages and plans routes.",
    points: ["Run data, risk, route and cost analysis", "Compare Fastest, Safest and Cheapest", "Record the decision and accepted risks", "Submit for approval and monitor at sea"],
  },
  {
    icon: TbUserShield,
    role: "Admin",
    text: "Reviews and approves voyages.",
    points: ["See every submission with the full reasoning", "Approve or reject with comments", "Manage vessels, zones and users", "Full audit trail of every change"],
  },
];

const PORTS: Port[] = [
  { x: 190, y: 60, name: "Rotterdam" },
  { x: 330, y: 150, name: "Mumbai" },
  { x: 242, y: 122, name: "Suez" },
  { x: 200, y: 238, name: "Cape" },
];

const ROUTE_STATS: RouteStat[] = [
  { label: "Fastest", days: "21.4 d", cost: "$1.18M", chip: "bg-sea-100 text-sea-700" },
  { label: "Safest", days: "34.0 d", cost: "$1.42M", chip: "bg-success-soft text-success" },
  { label: "Cheapest", days: "21.9 d", cost: "$1.11M", chip: "bg-warning-soft text-warning-strong" },
];

const NAV_LINKS: [string, string][] = [
  ["Features", "#features"],
  ["How it works", "#how"],
  ["Roles", "#roles"],
];

/* ---------- Hero visual: simple route map ---------- */
function RouteCard() {
  return (
    <div className="relative rounded-2xl border border-sea-100 bg-white p-4 shadow-xl shadow-sea-900/10">
      <div className="flex items-center justify-between px-1 pb-3">
        <p className="text-sm font-semibold text-sea-900">VOY-2026-0007 · Mumbai → Rotterdam</p>
        <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">Recommended</span>
      </div>

      <svg viewBox="0 0 400 260" className="w-full rounded-xl bg-sea-50" role="img" aria-label="Route map comparing Suez and Cape routes">
        {/* dot grid */}
        {Array.from({ length: 13 }).map((_, r) =>
          Array.from({ length: 20 }).map((_, c) => (
            <circle key={`${r}-${c}`} cx={10 + c * 20} cy={10 + r * 20} r={1} className="fill-sea-200" />
          ))
        )}
        {/* Cape route (Safest) */}
        <path
          d="M330 150 C 300 205 245 245 200 238 C 150 230 128 160 148 105 C 158 78 175 64 190 60"
          fill="none"
          strokeWidth={3}
          strokeDasharray="6 6"
          className="stroke-success"
        />
        {/* Suez route (Fastest) */}
        <path d="M330 150 C 292 150 262 142 242 122 S 208 78 190 60" fill="none" strokeWidth={4} className="stroke-sea-500" />
        {/* risk zone */}
        <rect x={262} y={128} width={36} height={22} rx={4} strokeWidth={1} className="fill-danger/15 stroke-danger" />
        {/* ports + points */}
        {PORTS.map((p) => (
          <g key={p.name}>
            <circle cx={p.x} cy={p.y} r={6} strokeWidth={2.5} className="fill-white stroke-sea-700" />
            <text x={p.x + 10} y={p.y + 4} className="fill-sea-900 text-[11px] font-semibold">
              {p.name}
            </text>
          </g>
        ))}
        <text x={266} y={162} className="fill-danger text-[9px] font-semibold">
          Piracy
        </text>
      </svg>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {ROUTE_STATS.map((r) => (
          <div key={r.label} className="rounded-lg border border-slate-200 p-2.5">
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", r.chip)}>{r.label}</span>
            <p className="mt-2 text-sm font-semibold text-slate-900">{r.days}</p>
            <p className="text-xs text-slate-500">{r.cost}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 px-1 text-xs text-slate-400">Sample figures for illustration.</p>
    </div>
  );
}

/* ---------- Page ---------- */
export default function HomePage() {
  const [user, setUser] = useState<CurrentUser>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user?: CurrentUser } | null) => setUser(d?.user ?? null))
      .catch(() => {});
  }, []);

  const dashHref = user?.role === "Admin" ? "/admin" : "/planner";

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-sea-500 text-white">
              <TbShip className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold text-sea-900">Voyage Ops</span>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map(([label, href]) => (
              <a key={href} href={href} className="text-sm font-medium text-slate-600 hover:text-sea-700">
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link href={dashHref} className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600">
                Go to dashboard <TbArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold text-sea-700 hover:bg-sea-50">
                  <TbLogin className="h-4 w-4" aria-hidden="true" /> Login
                </Link>
                <Link href="/register" className="rounded-md bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-sea-50 to-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sea-200 bg-white px-3 py-1 text-xs font-semibold text-sea-700">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              Risk-aware voyage planning
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight text-sea-900 sm:text-4xl lg:text-5xl">
              Plan safer, cheaper voyages before the ship leaves port.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Voyage Ops checks weather at the time the ship will arrive, flags piracy and conflict zones, and compares Fastest, Safest and Cheapest routes with full cost, ETA and CO₂. Then it sends your decision for approval.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={user ? dashHref : "/register"}
                className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-sea-600"
              >
                {user ? "Open dashboard" : "Get started free"} <TbArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              {!user && (
                <Link href="/login" className="inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-5 py-3 text-base font-semibold text-sea-700 hover:bg-sea-50">
                  Log in
                </Link>
              )}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              {["Arrival-time weather", "No-go zone detection", "Approval workflow"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <TbCheck className="h-4 w-4 text-success" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <RouteCard />
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
          {STATS.map(([value, label]) => (
            <div key={label} className="text-center">
              <p className="text-2xl font-bold text-sea-700 sm:text-3xl">{value}</p>
              <p className="mt-1 text-sm text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">Features</p>
            <h2 className="mt-2 text-3xl font-bold text-sea-900">Everything a voyage team needs, from shore to ship</h2>
            <p className="mt-3 text-base text-slate-600">One platform for planning, risk, cost, compliance and collaboration.</p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, status }) => (
              <div
                key={title}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-sea-200 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-sea-100 text-sea-700 transition-colors group-hover:bg-sea-500 group-hover:text-white">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      status === "Live" ? "bg-success-soft text-success" : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {status}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold leading-snug text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-sea-50">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">How it works</p>
            <h2 className="mt-2 text-3xl font-bold text-sea-900">From port pair to approved voyage in four steps</h2>
          </div>
          <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-xl border border-sea-100 bg-white p-6 shadow-sm">
                <span className="absolute -top-3 left-6 rounded-full bg-sea-500 px-2.5 py-0.5 text-xs font-bold text-white">Step {i + 1}</span>
                <Icon className="h-7 w-7 text-sea-600" aria-hidden="true" />
                <h3 className="mt-3 text-lg font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="scroll-mt-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">Built for your team</p>
            <h2 className="mt-2 text-3xl font-bold text-sea-900">Two roles, one source of truth</h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {ROLES.map(({ icon: Icon, role, text, points }) => (
              <div key={role} className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-sea-500 text-white">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900">{role}</h3>
                    <p className="text-sm text-slate-500">{text}</p>
                  </div>
                </div>
                <ul className="mt-6 flex flex-col gap-2.5">
                  {points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-slate-700">
                      <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" /> {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-white px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-7xl rounded-2xl bg-gradient-to-br from-sea-600 to-sea-900 px-6 py-14 text-center shadow-xl sm:px-12">
          <h2 className="text-3xl font-bold text-white">Ready to plan your next voyage?</h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-sea-100">Create an account and run your first risk-aware route in a few minutes.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {user ? (
              <Link href={dashHref} className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 text-base font-semibold text-sea-700 hover:bg-sea-50">
                Go to dashboard <TbArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link href="/register" className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 text-base font-semibold text-sea-700 hover:bg-sea-50">
                  Create account <TbArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
                <Link href="/login" className="inline-flex items-center gap-2 rounded-md border border-white/40 px-5 py-3 text-base font-semibold text-white hover:bg-white/10">
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <TbShip className="h-4 w-4 text-sea-600" aria-hidden="true" />
            <span className="font-semibold text-sea-900">Voyage Ops</span>
            <span>· Risk-aware route planning</span>
          </div>
          <p>©  Voyage Ops</p>
        </div>
      </footer>
    </div>
  );
}