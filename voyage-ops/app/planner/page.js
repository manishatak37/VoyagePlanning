"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/layout/TopBar";

const cn = (...c) => c.filter(Boolean).join(" ");

/* ---------- Static content ---------- */
const STEPS = [
  { title: "Voyage Setup", desc: "Vessel, ports, dates, cargo and priority.", icon: "clipboard", mode: "You decide" },
  { title: "Data Ingestion", desc: "Weather, waves, piracy and closures for every node.", icon: "database", mode: "Automatic" },
  { title: "Risk Assessment", desc: "A risk score for each node and sea lane.", icon: "gauge", mode: "Automatic" },
  { title: "Route Generation", desc: "Fastest, Safest and Cheapest paths.", icon: "route", mode: "Automatic" },
  { title: "Cost & ETA", desc: "Fuel, tolls, CO₂ and ETA against your deadline.", icon: "dollar", mode: "Automatic" },
  { title: "Route Selection", desc: "Compare options, pick one, add your reason.", icon: "check", mode: "You decide" },
  { title: "What-If", desc: "Close Suez or add a storm and see the impact.", icon: "zap", mode: "Optional" },
  { title: "Review & Submit", desc: "Send the plan to Admin for approval.", icon: "send", mode: "You decide" },
];

const MODE_STYLE = {
  Automatic: "bg-sea-100 text-sea-700",
  "You decide": "bg-slate-100 text-slate-700",
  Optional: "border border-dashed border-slate-300 text-slate-500",
};

const PLANNER_CAN = [
  "Create voyage requests and run the route analysis",
  "Compare routes and run What-If simulations",
  "Submit routes for approval or save as draft",
  "Mark approved voyages In Transit, then Completed",
  "Respond to alerts and re-plan proposals",
];

const ADMIN_DOES = [
  "Approves or rejects submitted routes",
  "Manages vessels, ports, nodes and sea lanes",
  "Re-approves large mid-voyage changes",
];

const USPS = [
  { icon: "zap", title: "Continuous re-planning", desc: "Routes are re-checked while the ship is at sea and re-planned when risk changes." },
  { icon: "dollar", title: "Disruption cost, in advance", desc: "See extra days, fuel cost and late deliveries before you commit." },
  { icon: "shield", title: "Explainable & approved", desc: "Every route comes with a plain-English reason and goes through Admin approval." },
];

const STATUS_STYLE = {
  Draft: ["bg-slate-100 text-slate-700", "Draft"],
  Optimized: ["bg-sea-100 text-sea-700", "Optimized"],
  Submitted: ["bg-warning-soft text-warning-strong", "Pending Approval"],
  Approved: ["bg-success-soft text-success", "Approved"],
  Rejected: ["bg-danger-soft text-danger", "Rejected"],
  Active: ["bg-sea-100 text-sea-700", "In Transit"],
  ReplanProposed: ["bg-risk-high-soft text-risk-high", "Re-plan Proposed"],
  Completed: ["bg-success-soft text-success", "Completed"],
  Cancelled: ["bg-slate-100 text-slate-500", "Cancelled"],
};

const TONE = {
  sea: "bg-sea-100 text-sea-700",
  warning: "bg-warning-soft text-warning-strong",
  danger: "bg-danger-soft text-danger",
  slate: "bg-slate-100 text-slate-600",
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

/* ---------- Small pieces ---------- */
function StatusBadge({ status }) {
  const [cls, label] = STATUS_STYLE[status] || ["bg-slate-100 text-slate-700", status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

function RiskBadge({ score }) {
  if (score == null) return <span className="text-sm text-slate-400">—</span>;
  const s = Number(score);
  const [cls, label] =
    s >= 8 ? ["bg-danger-soft text-danger", "Critical"]
    : s >= 6 ? ["bg-risk-high-soft text-risk-high", "High"]
    : s >= 3 ? ["bg-warning-soft text-warning-strong", "Medium"]
    : ["bg-success-soft text-success", "Low"];
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", cls)}>
      {label} · {s.toFixed(1)}
    </span>
  );
}

function StatCard({ label, value, hint, icon, tone, href, loading }) {
  return (
    <Link
      href={href}
      className="group rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-sea-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/20"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <span className={cn("grid h-9 w-9 place-items-center rounded-md", TONE[tone])}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
      </div>
      {loading ? (
        <div className="mt-2 h-9 w-14 animate-pulse rounded bg-slate-200" />
      ) : (
        <p className="mt-1 text-3xl font-bold text-sea-900">{value}</p>
      )}
      <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
        {hint}
        <Icon name="arrowRight" className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
      </p>
    </Link>
  );
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function HeroIllustration() {
  const points = [[20, 140], [110, 110], [200, 80], [285, 30]];
  return (
    <svg viewBox="0 0 300 180" className="w-full" aria-hidden="true">
      <path d="M20 140 C 80 60, 140 160, 200 80 S 280 40, 285 30" className="fill-none stroke-white/40" strokeWidth="2" strokeDasharray="6 6" />
      <path d="M20 140 C 80 60, 140 160, 200 80" className="fill-none stroke-white" strokeWidth="3" strokeLinecap="round" />
      {points.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="11" className="fill-white/10" />
          <circle cx={x} cy={y} r="5" className={i === 2 ? "fill-white" : "fill-sea-200"} />
        </g>
      ))}
      <g transform="translate(150 118)">
        <rect width="130" height="48" rx="8" className="fill-white/10 stroke-white/20" />
        <text x="12" y="19" fontSize="10" className="fill-sea-100">Route risk</text>
        <text x="12" y="38" fontSize="16" fontWeight="700" className="fill-white">3.2 · Low</text>
      </g>
    </svg>
  );
}

function WhatIfIllustration() {
  return (
    <svg viewBox="0 0 400 210" className="mt-3 w-full" role="img" aria-label="Route re-planned around Africa after Suez closure">
      {/* Land */}
      <path d="M20 10 H140 Q150 40 120 55 Q80 62 40 50 Q15 40 20 10Z" className="fill-slate-200" />
      <path d="M150 72 Q200 62 230 82 Q250 122 225 172 Q205 197 190 192 Q170 152 150 122 Q135 92 150 72Z" className="fill-slate-200" />
      <path d="M310 52 Q350 47 360 72 Q350 102 335 122 Q320 102 310 82Z" className="fill-slate-200" />

      {/* Original route via Suez (blocked) */}
      <path d="M318 92 Q260 72 190 64 Q120 58 60 54" className="fill-none stroke-slate-400" strokeWidth="2" strokeDasharray="5 5" />

      {/* New route around the Cape */}
      <path d="M318 92 Q300 172 210 198 Q160 204 140 152 Q110 92 60 54" className="fill-none stroke-sea-500" strokeWidth="3" strokeLinecap="round" />

      {/* Suez closed */}
      <circle cx="190" cy="64" r="9" className="fill-danger" />
      <path d="M186 60l8 8M194 60l-8 8" className="stroke-white" strokeWidth="2" strokeLinecap="round" />

      {/* Ports */}
      <circle cx="318" cy="92" r="5" className="fill-sea-700" />
      <circle cx="60" cy="54" r="5" className="fill-sea-700" />
      <circle cx="198" cy="199" r="4" className="fill-sea-500" />
      <circle cx="140" cy="152" r="6" className="fill-sea-500 stroke-white" strokeWidth="2" />

      <text x="326" y="96" fontSize="10" fontWeight="600" className="fill-slate-700">Mumbai</text>
      <text x="22" y="72" fontSize="10" fontWeight="600" className="fill-slate-700">Rotterdam</text>
      <text x="203" y="52" fontSize="10" fontWeight="600" className="fill-danger">Suez closed</text>
      <text x="206" y="194" fontSize="10" fontWeight="600" className="fill-slate-700">Cape</text>
    </svg>
  );
}

/* ---------- Page ---------- */
export default function PlannerDashboard() {
  const [summary, setSummary] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState("Welcome");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sRes, mRes] = await Promise.all([fetch("/api/planner/summary"), fetch("/api/auth/me")]);
      const sData = await sRes.json().catch(() => ({}));
      if (!sRes.ok) throw new Error(sData.error || "Could not load your dashboard");
      setSummary(sData);
      const mData = await mRes.json().catch(() => ({}));
      if (mRes.ok) setUser(mData.user);
    } catch (e) {
      setError(e.message || "Could not load your dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Set after mount to avoid server/client time mismatch
  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
  }, []);

  const counts = summary?.counts || {};
  const recent = summary?.recentVoyages || [];
  const firstName = user?.name?.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      {/* ① Hero */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-sea-800 via-sea-700 to-sea-500 p-6 text-white shadow-sm sm:p-8">
        <div className="relative z-10 grid items-center gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sea-100">
              <Icon name="ship" className="h-3.5 w-3.5" />
              Planner workspace
            </span>
            <h1 className="mt-4 text-2xl font-bold">
              {greeting}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="mt-2 max-w-xl text-base text-sea-100">
              Plan risk-aware routes, compare the fastest, safest and cheapest options, test
              disruptions before they happen, and send your plan to Admin for approval, all in one flow.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href="/planner/voyages/new"
                className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-sea-700 shadow-sm transition-colors hover:bg-sea-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
              >
                <Icon name="plus" className="h-4 w-4" />
                Plan a Route
              </Link>
              <Link
                href="/planner/voyages"
                className="inline-flex items-center gap-2 rounded-md border border-white/30 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
              >
                View My Voyages
              </Link>
            </div>
          </div>
          <div className="hidden lg:col-span-2 lg:block">
            <HeroIllustration />
          </div>
        </div>

        {/* Waves */}
        <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full" viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 40 C 200 80 400 0 600 40 S 1000 80 1200 40 V80 H0Z" className="fill-white/5" />
          <path d="M0 55 C 250 85 450 25 700 55 S 1050 85 1200 55 V80 H0Z" className="fill-white/10" />
        </svg>
      </section>

      {/* Error */}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{error}</span>
          <button
            type="button"
            onClick={load}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-danger/30 bg-white px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft"
          >
            <Icon name="refresh" className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Rejected notice */}
      {!loading && counts.rejected > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
          <span className="flex items-center gap-2">
            <Icon name="alert" className="h-4 w-4" />
            {counts.rejected} voyage{counts.rejected > 1 ? "s were" : " was"} rejected. Check the Admin's comments and resubmit.
          </span>
          <Link href="/planner/voyages?status=Rejected" className="font-semibold underline-offset-2 hover:underline">
            Review
          </Link>
        </div>
      )}

      {/* ② KPIs */}
      <section className="flex flex-col gap-4">
        <SectionHeader title="At a glance" subtitle="Your voyages and alerts right now." />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Drafts" value={counts.drafts ?? 0} hint="In progress" icon="file" tone="slate" href="/planner/voyages?status=Drafts" loading={loading} />
          <StatCard label="Pending approval" value={counts.pendingApproval ?? 0} hint="Waiting for Admin" icon="clock" tone="warning" href="/planner/voyages?status=Submitted" loading={loading} />
          <StatCard label="In transit" value={counts.inTransit ?? 0} hint="Ships at sea" icon="ship" tone="sea" href="/planner/voyages?status=InTransit" loading={loading} />
          <StatCard
            label="Unread alerts"
            value={summary?.unreadAlerts ?? 0}
            hint={(summary?.unreadAlerts ?? 0) > 0 ? "Needs attention" : "All clear"}
            icon="bell"
            tone={(summary?.unreadAlerts ?? 0) > 0 ? "danger" : "slate"}
            href="/planner/alerts"
            loading={loading}
          />
        </div>
      </section>

      {/* ③ How it works */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <SectionHeader
          title="How route planning works"
          subtitle="Eight stages from request to approval. The system runs the heavy analysis; you make the decisions."
        />
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-xl border border-slate-200 p-4 transition hover:border-sea-200 hover:bg-sea-50">
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-sea-500 text-sm font-bold text-white">{i + 1}</span>
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold leading-none", MODE_STYLE[s.mode])}>{s.mode}</span>
              </div>
              <div className="mt-3 flex items-center gap-2 text-sea-700">
                <Icon name={s.icon} className="h-4 w-4" />
                <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">{s.desc}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-slate-500">
          Steps 2–5 run automatically when you click <span className="font-semibold text-slate-700">Run Analysis</span>. Your progress is saved after every step.
        </p>
      </section>

      {/* ④ Recent voyages + role */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Recent voyages</h2>
              <p className="mt-0.5 text-sm text-slate-500">Your 5 most recently updated voyages</p>
            </div>
            <Link href="/planner/voyages" className="inline-flex items-center gap-1 text-sm font-semibold text-sea-500 hover:text-sea-600">
              View all
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3 p-6">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-md bg-slate-100" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
                <Icon name="route" className="h-6 w-6" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-900">No voyages yet</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Plan your first route to see it here with its status, risk and ETA.
              </p>
              <Link
                href="/planner/voyages/new"
                className="mt-4 inline-flex items-center gap-2 rounded-md border border-sea-200 bg-white px-4 py-2 text-sm font-semibold text-sea-700 transition-colors hover:bg-sea-50"
              >
                <Icon name="plus" className="h-4 w-4" />
                Plan your first route
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left">
                    {["Voyage", "Route", "Status", "Risk", "ETA"].map((h) => (
                      <th key={h} className="px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((v) => (
                    <tr key={v._id} className="transition-colors hover:bg-sea-50">
                      <td className="px-6 py-3">
                        <p className="font-semibold text-slate-900">{v.voyageNo}</p>
                        {v.vessel?.name && <p className="text-xs text-slate-500">{v.vessel.name}</p>}
                      </td>
                      <td className="px-6 py-3 text-slate-700">
                        <span className="whitespace-nowrap">{v.origin?.name}</span>
                        <span className="mx-1.5 text-slate-400">→</span>
                        <span className="whitespace-nowrap">{v.destination?.name}</span>
                      </td>
                      <td className="px-6 py-3"><StatusBadge status={v.status} /></td>
                      <td className="px-6 py-3"><RiskBadge score={v.risk} /></td>
                      <td className="whitespace-nowrap px-6 py-3 text-slate-700">{fmtDate(v.eta)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Your role: Planner</h2>
            <p className="mt-1 text-sm text-slate-500">What you do, and what the Admin handles.</p>
            <ul className="mt-4 flex flex-col gap-2">
              {PLANNER_CAN.map((t) => (
                <li key={t} className="flex gap-2 text-sm text-slate-700">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                    <Icon name="check" className="h-3 w-3" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Handled by Admin</p>
            <ul className="mt-2 flex flex-col gap-2">
              {ADMIN_DOES.map((t) => (
                <li key={t} className="flex gap-2 text-sm text-slate-500">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                    <Icon name="lock" className="h-3 w-3" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-sea-100 bg-sea-50 p-6">
            <div className="flex items-center gap-2 text-sea-800">
              <Icon name="bulb" className="h-5 w-5" />
              <h3 className="text-sm font-semibold">Tip</h3>
            </div>
            <p className="mt-2 text-sm text-sea-700">
              Run a What-If before submitting. Admins approve faster when they can see the route has
              already been tested against a disruption.
            </p>
          </div>
        </div>
      </section>

      {/* ⑤ Demo / info */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <SectionHeader
          title="See it in action"
          subtitle="The What-If simulator shows what a disruption costs before it happens."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sea-100 px-2.5 py-1 text-xs font-semibold text-sea-700">
              <Icon name="sparkle" className="h-3.5 w-3.5" />
              Example scenario
            </span>
          }
        />
        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-sea-50 p-4 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-sea-900">Scenario: Suez Canal closed</p>
              <span className="text-xs text-slate-500">Mumbai → Rotterdam</span>
            </div>
            <WhatIfIllustration />
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning-strong">+3 days</span>
              <span className="rounded-full bg-risk-high-soft px-2.5 py-1 text-xs font-semibold text-risk-high">+$240K fuel</span>
              <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">Risk 8.1 → 3.2</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-2">
                <span className="w-6 border-t-2 border-dashed border-slate-400" /> Original route
              </span>
              <span className="flex items-center gap-2">
                <span className="w-6 border-t-2 border-sea-500" /> Re-planned route
              </span>
              <span>Illustrative figures</span>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-2">
            {USPS.map((u) => (
              <div key={u.title} className="flex gap-4 rounded-xl border border-slate-200 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-sea-100 text-sea-700">
                  <Icon name={u.icon} className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{u.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{u.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <p className="pb-2 text-center text-xs text-slate-500">Voyage Ops · Planner workspace</p>
    </div>
  );
}