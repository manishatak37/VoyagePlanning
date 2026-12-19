"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { IconType } from "react-icons";
import { useRouter } from "next/navigation";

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
  TbSparkles,
  TbX,
  TbLock,
} from "react-icons/tb";

/* ---------- Types ---------- */
type Feature = { icon: IconType; title: string; text: string; status: "Live" | "Roadmap" };
type Step = { icon: IconType; title: string; text: string };
type Role = { icon: IconType; role: string; text: string; points: string[] };
type CurrentUser = { name?: string; email?: string; role?: string } | null;

const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* status: "Live" = built in this app, "Roadmap" = planned. Change these as you build. */
const FEATURES: Feature[] = [
  {
    icon: TbSparkles,
    title: "What-if Disruption Simulator",
    text: "Close a canal, draw a storm, raise fuel prices or delay departure, and instantly see how the best route, cost, ETA and CO₂ change. Nothing real is touched.",
    status: "Live",
  },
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



const NAV_LINKS: [string, string][] = [
  ["Features", "#features"],
  ["How it works", "#how"],
  ["Roles", "#roles"],
];

/* ---------- Hero visual: animated "what if Suez closes" story ---------- */
const SUEZ_PATH = "M330 150 C 300 150 280 146 268 140 S 250 120 240 110 S 214 84 190 55";
const CAPE_PATH = "M330 150 C 312 192 270 236 214 240 C 158 244 128 200 134 150 C 140 104 164 74 190 55";
const PHASES = [3500, 1500, 5000]; // today → closure → what-if (ms)

function useCountUp(target: number, run: boolean, ms = 1500) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) {
      setV(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(target * (1 - Math.pow(1 - p, 3))); // ease-out
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return v;
}

function SimulatorPreview({ onRun }: { onRun: () => void }) {
  const [phase, setPhase] = useState(0); // 0 today · 1 closed · 2 what-if
  const [cycle, setCycle] = useState(0); // restarts animations each loop
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      setPhase(2);
      return;
    }
    const t = setTimeout(() => {
      if (phase === 2) setCycle((c) => c + 1);
      setPhase((p) => (p + 1) % 3);
    }, PHASES[phase]);
    return () => clearTimeout(t);
  }, [phase]);

  const showWhatIf = phase === 2;
  const days = useCountUp(9.8, showWhatIf && !still);
  const cost = useCountUp(410, showWhatIf && !still);
  const shown = (n: number, real: number) => (still ? real : n);

  const caption = ["Today · via Suez · 21.4 days", "Suez Canal closed!", "What-if · via Cape of Good Hope · 31.2 days"][phase];

  return (
    <div className="relative rounded-2xl border border-sea-100 bg-white/90 p-4 shadow-2xl shadow-sea-900/15 backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-sea-500 text-white">
          <TbSparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-base font-semibold text-sea-900">What if the Suez Canal closes?</p>
      </div>

      <div className="mt-3 grid gap-4 sm:grid-cols-[1.3fr_1fr]">
        {/* Left: map (cropped to the route area) */}
        <svg viewBox="110 30 270 225" className="max-h-72 w-full rounded-xl bg-sea-50" role="img" aria-label="Animated route: Suez closes and the ship reroutes via the Cape">
          {Array.from({ length: 13 }).map((_, r) =>
            Array.from({ length: 20 }).map((_, c) => <circle key={`${r}-${c}`} cx={10 + c * 20} cy={10 + r * 20} r={1} className="fill-sea-200" />)
          )}

          <path id="suez-route" d={SUEZ_PATH} fill="none" strokeWidth={2} strokeDasharray="4 6" className="stroke-slate-300" />
          <path id="cape-route" d={CAPE_PATH} fill="none" strokeWidth={2} strokeDasharray="4 6" className="stroke-slate-300" />
          {phase === 0 && (
            <path key={`s${cycle}`} d={SUEZ_PATH} pathLength={1} strokeDasharray={1} fill="none" strokeWidth={4} strokeLinecap="round" className="animate-draw stroke-sea-500" />
          )}
          {phase >= 1 && !showWhatIf && <path d={SUEZ_PATH} fill="none" strokeWidth={4} strokeLinecap="round" className="stroke-sea-500/40" />}
          {showWhatIf && (
            <path key={`c${cycle}`} d={CAPE_PATH} pathLength={1} strokeDasharray={1} fill="none" strokeWidth={4} strokeLinecap="round" className="animate-draw stroke-success" />
          )}

          {phase >= 1 && (
            <g>
              {!still && <circle cx={240} cy={110} className="animate-pulse-ring fill-none stroke-danger" strokeWidth={2} r={6} />}
              <circle cx={240} cy={110} r={9} className="fill-danger" />
              <path d="M236 106 L244 114 M244 106 L236 114" strokeWidth={2.5} strokeLinecap="round" className="stroke-white" />
            </g>
          )}

          {[
            [190, 55, "Rotterdam"],
            [330, 150, "Mumbai"],
            [240, 110, "Suez"],
            [214, 240, "Cape"],
          ].map(([x, y, name]) => (
            <g key={name as string}>
              <circle cx={x as number} cy={y as number} r={5} strokeWidth={2.5} className="fill-white stroke-sea-700" />
              <text x={(x as number) + 9} y={(y as number) + 4} className="fill-sea-900 text-[11px] font-semibold">
                {name}
              </text>
            </g>
          ))}

          {phase !== 1 && !still && (
            <g key={`ship${phase}${cycle}`}>
              <path d="M-7 -4 L7 0 L-7 4 Z" className={showWhatIf ? "fill-success" : "fill-sea-700"} />
              <animateMotion dur={showWhatIf ? "4.5s" : "3.2s"} rotate="auto" fill="freeze">
                <mpath href={showWhatIf ? "#cape-route" : "#suez-route"} />
              </animateMotion>
            </g>
          )}
        </svg>

        {/* Right: story + numbers */}
        <div className="flex flex-col gap-2.5">
          <p className={`text-sm font-semibold ${phase === 1 ? "text-danger" : showWhatIf ? "text-success" : "text-sea-700"}`}>{caption}</p>

          <div className="grid grid-cols-2 gap-2">
            <div className={`rounded-xl border-2 p-2.5 transition-all duration-500 ${!showWhatIf ? "border-sea-300 bg-sea-50" : "border-slate-200 opacity-60"}`}>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Today</p>
              <p className="text-lg font-bold text-sea-900">21.4 d</p>
              <p className="text-xs text-slate-600">$1.18M · Suez</p>
            </div>
            <div className={`rounded-xl border-2 p-2.5 transition-all duration-500 ${showWhatIf ? "border-success bg-success-soft" : "border-slate-200 opacity-60"}`}>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">What-if</p>
              <p className="text-lg font-bold text-sea-900">31.2 d</p>
              <p className="text-xs text-slate-600">$1.59M · Cape</p>
            </div>
          </div>

          <div className={`rounded-lg px-3 py-2 text-center text-sm font-semibold text-white transition-colors duration-500 ${showWhatIf ? "bg-sea-900" : "bg-slate-300"}`}>
            {showWhatIf || still ? `+${shown(days, 9.8).toFixed(1)} days · +$${Math.round(shown(cost, 410))}K` : "Watch what a closure costs…"}
          </div>

          <button
            type="button"
            onClick={onRun}
            className="mt-auto inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] hover:bg-sea-600"
          >
            <TbSparkles className="h-4 w-4" aria-hidden="true" /> Run it yourself
          </button>
          <p className="text-center text-xs text-slate-400">Sample figures for illustration.</p>
        </div>
      </div>
    </div>
  );

}



/* ---------- "Log in first" popup ---------- */
function LoginPrompt({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="float-right -mr-2 -mt-2 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
          <TbX className="h-5 w-5" />
        </button>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-sea-100 text-sea-600">
          <TbLock className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-xl font-bold text-sea-900">Log in to use the Simulator</h2>
        <p className="mt-2 text-sm text-slate-600">The What-if Simulator runs on live weather and your fleet data, so you need an account.</p>
        <div className="mt-6 flex flex-col gap-2">
          <Link href="/login" className="rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
            Log in
          </Link>
          <Link href="/register" className="rounded-md border border-sea-200 px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
            Create an account
          </Link>
        </div>
      </div>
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
      .catch(() => { });
  }, []);

  const dashHref = user?.role === "Admin" ? "/admin" : "/planner";
  const router = useRouter();
  const [showLogin, setShowLogin] = useState(false);
  const simHref = user?.role === "Admin" ? "/admin/simulator" : "/planner/simulator";
  const openSimulator = () => (user ? router.push(simHref) : setShowLogin(true));

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-4 px-4 py-3 sm:px-6">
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
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 top-10 h-72 w-72 animate-float rounded-full bg-sea-300/30 blur-3xl" />
          <div className="absolute right-0 top-40 h-96 w-96 animate-float rounded-full bg-success/15 blur-3xl" style={{ animationDelay: "-6s" }} />
        </div>
                <div className="relative mx-auto grid max-w-[90rem] items-center gap-10 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:px-10 lg:pt-8 lg:pb-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sea-200 bg-white px-3 py-1 text-xs font-semibold text-sea-700">
              <TbSparkles className="h-3.5 w-3.5 text-sea-500" aria-hidden="true" />
              New: What-if Disruption Simulator
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight text-sea-900 sm:text-4xl lg:text-5xl">
              See what a disruption costs before it happens.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Close a canal, add a storm, raise fuel prices or delay departure, and instantly compare the best route, cost, ETA and CO₂. Then plan, approve and replan voyages with risk-aware routing.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={openSimulator}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-sea-600"
              >
                <TbSparkles className="h-5 w-5" aria-hidden="true" /> Try the What-if Simulator
              </button>
              {user ? (
                <Link href={dashHref} className="inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-5 py-3 text-base font-semibold text-sea-700 hover:bg-sea-50">
                  Open dashboard <TbArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              ) : (
                <Link href="/login" className="inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-5 py-3 text-base font-semibold text-sea-700 hover:bg-sea-50">
                  Log in
                </Link>
              )}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              {["Live weather at arrival time", "Suez vs Cape in one click", "Nothing real is changed"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <TbCheck className="h-4 w-4 text-success" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>

          <SimulatorPreview onRun={openSimulator} />
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[90rem] grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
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
        <div className="mx-auto max-w-[90rem] px-4 py-20 sm:px-6">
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
        <div className="mx-auto max-w-[90rem] px-4 py-20 sm:px-6">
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
        <div className="mx-auto max-w-[90rem] px-4 py-20 sm:px-6">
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
        <div className="mx-auto max-w-[90rem] rounded-2xl bg-gradient-to-br from-sea-600 to-sea-900 px-6 py-14 text-center shadow-xl sm:px-12">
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
        <div className="mx-auto flex max-w-[90rem] flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <TbShip className="h-4 w-4 text-sea-600" aria-hidden="true" />
            <span className="font-semibold text-sea-900">Voyage Ops</span>
            <span>· Risk-aware route planning</span>
          </div>
          <p>©  Voyage Ops</p>
        </div>
      </footer>
      {showLogin && <LoginPrompt onClose={() => setShowLogin(false)} />}
    </div>
  );
}