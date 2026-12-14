"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  TbArrowLeft,
  TbArrowRight,
  TbDeviceFloppy,
  TbRefresh,
  TbSend,
  TbX,
  TbAlertTriangle,
  TbTools,
  TbInfoCircle,
  TbRoute,
  TbClock,
  TbCloudStorm,
  TbMapPin,
  TbShieldCheck,
  TbListCheck,
  TbBolt,
  TbCurrencyDollar,
  TbStar,
  TbLeaf,
  TbCalendarCheck,
  TbLock,
} from "react-icons/tb";
import Stepper from "@/components/planner/Stepper";
import VoyageSetup, { EMPTY_SETUP, validateSetup, todayStr } from "@/components/planner/steps/VoyageSetup";
import DataIngestion from "@/components/planner/steps/DataIngestion";
import RiskAssessment from "@/components/planner/steps/RiskAssessment";
import RouteGeneration from "@/components/planner/steps/RouteGeneration";
import CostEta from "@/components/planner/steps/CostEta";
import RouteSelection from "@/components/planner/steps/RouteSelection";
import SubmitReview from "@/components/planner/steps/SubmitReview";
import { EMPTY_DECISION, normalizeDecision, readiness, routeKey, suggestDecision } from "@/lib/pipeline/tradeoffs";

const cn = (...c) => c.filter(Boolean).join(" ");

const PLAN_STEPS = [
  { key: "setup", label: "Setup", phase: "Setup" },
  { key: "data", label: "Data", phase: "Analysis" },
  { key: "risk", label: "Risk", phase: "Analysis" },
  { key: "routes", label: "Routes", phase: "Analysis" },
  { key: "cost", label: "Cost & ETA", phase: "Analysis" },
  { key: "select", label: "Select", phase: "Decide" },
  { key: "submit", label: "Submit", phase: "Decide" },
];

const FIRST_SAVE_STEP = 4; // Save draft from "Cost & ETA" onwards
const SELECT_STEP = 5;
const SUBMIT_STEP = 6;
const STALE_HOURS = 6;
const STORAGE_KEY = "voyage-ops:new-voyage-setup";

const routesForCost = (a) =>
  (a.routes?.options || a.cost?.options || []).map((o) => ({ labels: o.labels, path: o.path, recommended: o.recommended, fallback: o.fallback }));

// Server stages: each runs ONLY when you click Continue into it.
const STAGES = {
  1: { key: "ingest", url: "/api/pipeline/ingest", next: "find nodes", rerun: "Refresh data" },
  2: { key: "risk", url: "/api/pipeline/risk", next: "check risk", rerun: "Re-check risk" },
  3: { key: "routes", url: "/api/pipeline/routes", next: "generate routes", rerun: "Regenerate routes" },
  4: { key: "cost", url: "/api/pipeline/cost", next: "cost & ETA", rerun: "Recalculate", extra: (a) => ({ routes: routesForCost(a) }) },
};

const STAGE_TASKS = {
  1: [
    { icon: TbRoute, label: "Finding the sea corridor between the ports" },
    { icon: TbClock, label: "Estimating when the ship reaches each node" },
    { icon: TbCloudStorm, label: "Fetching weather at those times (forecast + seasonal)" },
    { icon: TbMapPin, label: "Loading risk zones and closures" },
  ],
  2: [
    { icon: TbCloudStorm, label: "Checking weather at arrival against vessel limits" },
    { icon: TbShieldCheck, label: "Checking risk zones (piracy, conflict, storms)" },
    { icon: TbRoute, label: "Checking lanes: closures, canal draft, zone crossings" },
    { icon: TbListCheck, label: "Marking each point No-go, Avoid, Caution or Clear" },
  ],
  3: [
    { icon: TbBolt, label: "Finding the fastest route" },
    { icon: TbShieldCheck, label: "Finding the safest route (no piracy, no No-go)" },
    { icon: TbCurrencyDollar, label: "Finding the cheapest route" },
    { icon: TbStar, label: "Comparing routes and picking the recommended one" },
  ],
  4: [
    { icon: TbRoute, label: "Re-checking each route lane by lane" },
    { icon: TbCurrencyDollar, label: "Adding fuel, vessel time, canal tolls and port costs" },
    { icon: TbCalendarCheck, label: "Working out arrival at berth and the deadline gap" },
    { icon: TbLeaf, label: "Calculating CO₂ emissions" },
  ],
};

const toPayload = (f) => ({
  title: f.title.trim(),
  vessel: f.vessel,
  origin: f.origin,
  destination: f.destination,
  departureDate: f.departureDate,
  deadline: f.deadline || null,
  cargo: { type: f.cargoType || null, quantityTons: f.quantityTons === "" ? null : Number(f.quantityTons) },
  priority: f.priority,
  fuelPriceUsdPerTon: Number(f.fuelPriceUsdPerTon),
});

const timeAgo = (d) => {
  if (!d) return "";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};

/* ---------- Button ---------- */
const BTN = {
  primary: "bg-sea-500 text-white border-transparent hover:bg-sea-600",
  secondary: "bg-white text-sea-700 border-sea-200 hover:bg-sea-50",
  ghost: "bg-transparent text-sea-700 border-transparent hover:bg-sea-50",
};

function Btn({ variant = "secondary", icon: Icon, iconRight: IconRight, loading, children, className, ...props }) {
  return (
    <button
      type="button"
      {...props}
      disabled={loading || props.disabled}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border px-4 py-2.5 text-sm font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/20 disabled:cursor-not-allowed disabled:opacity-60",
        BTN[variant],
        className
      )}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
      ) : (
        Icon && <Icon className="h-4 w-4" aria-hidden="true" />
      )}
      {children}
      {IconRight && <IconRight className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/* ---------- Page ---------- */
export default function PlanRoutePage() {
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const [statuses, setStatuses] = useState(PLAN_STEPS.map(() => "pending"));
  const [form, setForm] = useState(EMPTY_SETUP);
  const [errors, setErrors] = useState({});
  const [lists, setLists] = useState({ vessels: [], ports: [] });
  const [listsLoading, setListsLoading] = useState(true);
  const [listsError, setListsError] = useState("");
  const [analysis, setAnalysis] = useState({});
  const [analysisError, setAnalysisError] = useState("");
  const [analyzedSetup, setAnalyzedSetup] = useState(null);
  const [notice, setNotice] = useState("");
  const [today, setToday] = useState("");

  // Select + drafts + submit
  const [voyage, setVoyage] = useState(null); // { _id, voyageNo, status, updatedAt, editable, adminComment }
  const [selectedKey, setSelectedKey] = useState(null);
  const [decision, setDecision] = useState(EMPTY_DECISION);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [dataAgeHours, setDataAgeHours] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const abortRef = useRef(null);
  const restored = useRef(false);

  const running = statuses.includes("running");
  const setupChanged = !!analyzedSetup && JSON.stringify(form) !== JSON.stringify(analyzedSetup);
  const readOnly = !!voyage && voyage.editable === false;
  const submitted = voyage?.status === "Submitted";

  const costOptions = analysis.cost?.options || [];
  const selected = costOptions.find((o) => routeKey(o) === selectedKey) || null;
  const normDecision = useMemo(() => normalizeDecision(decision, selected, costOptions), [decision, selected, costOptions]);
  const ready = useMemo(() => readiness(normDecision, selected, costOptions), [normDecision, selected, costOptions]);
  const snapshot = JSON.stringify({ form, selectedKey, decision: normDecision });
  const unsaved = !!voyage && savedSnapshot !== null && snapshot !== savedSnapshot;
  const tooOld = dataAgeHours != null && dataAgeHours > STALE_HOURS;

  useEffect(() => {
    setToday(todayStr());
  }, []);

  /* Load vessels and ports */
  const loadLists = useCallback(async () => {
    setListsLoading(true);
    setListsError("");
    try {
      const [vRes, pRes] = await Promise.all([fetch("/api/vessels"), fetch("/api/ports")]);
      const vData = await vRes.json().catch(() => ({}));
      const pData = await pRes.json().catch(() => ({}));
      if (!vRes.ok) throw new Error(vData.error || "Couldn't load vessels");
      if (!pRes.ok) throw new Error(pData.error || "Couldn't load ports");
      setLists({ vessels: vData.vessels || [], ports: pData.ports || [] });
    } catch (e) {
      setListsError(e.message || "Couldn't load vessels and ports");
    } finally {
      setListsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  /* Open a saved voyage (?draft=<id>) */
  const loadDraft = useCallback(async (id) => {
    setLoadingDraft(true);
    setSaveError("");
    try {
      const res = await fetch(`/api/voyages/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't open the draft");

      const { voyage: v, editor } = data;
      const loadedForm = { ...EMPTY_SETUP, ...editor.form };
      const opts = editor.cost?.options || [];
      const sel = opts.find((o) => routeKey(o) === editor.selectedKey) || opts.find((o) => o.recommended) || opts[0] || null;
      const key = sel ? routeKey(sel) : null;
      const dec = normalizeDecision(editor.decision, sel, opts);

      setVoyage(v);
      setForm(loadedForm);
      setAnalyzedSetup(loadedForm);
      setAnalysis({ cost: editor.cost });
      setSelectedKey(key);
      setDecision(dec);
      setDataAgeHours(editor.dataAgeHours);
      setStatuses(PLAN_STEPS.map((_, i) => (i <= 4 ? "done" : v.editable ? "pending" : "done")));
      setCurrent(v.editable ? SELECT_STEP : SUBMIT_STEP);
      setSavedSnapshot(JSON.stringify({ form: loadedForm, selectedKey: key, decision: dec }));
    } catch (e) {
      setSaveError(e.message || "Couldn't open the draft");
    } finally {
      setLoadingDraft(false);
    }
  }, []);

  /* First load: open a draft, or restore the unsaved setup form */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("draft");
    if (id) {
      loadDraft(id);
    } else {
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (raw) setForm({ ...EMPTY_SETUP, ...JSON.parse(raw) });
      } catch {}
    }
    restored.current = true;
  }, [loadDraft]);

  useEffect(() => {
    if (!restored.current || voyage) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form, voyage]);

  /* Setup changed after analysis → finished analysis steps become "Out of date" */
  useEffect(() => {
    if (!analyzedSetup) return;
    setStatuses((prev) =>
      prev.map((s, i) => (i >= 1 && i <= 4 && (s === "done" || s === "stale") ? (setupChanged ? "stale" : "done") : s))
    );
  }, [setupChanged, analyzedSetup]);

  /* New cost results → keep the selected route if it still exists, else pick the recommended one */
  useEffect(() => {
    const opts = analysis.cost?.options;
    if (!opts?.length) return;
    if (!selectedKey || !opts.some((o) => routeKey(o) === selectedKey)) {
      setSelectedKey(routeKey(opts.find((o) => o.recommended) || opts[0]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis.cost]);

  /* Any change after confirming → confirm again */
  useEffect(() => {
    setConfirmed(false);
  }, [snapshot]);

  /* Warn before leaving while running or with unsaved changes */
  useEffect(() => {
    if (!running && !unsaved) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [running, unsaved]);

  const updateField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: "" } : e));
  };

  const goTo = (i) => {
    setNotice("");
    setCurrent(Math.max(0, Math.min(i, PLAN_STEPS.length - 1)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* Run ONE stage. Clears this stage and every stage after it first. */
  const runStage = async (step) => {
    const stage = STAGES[step];
    if (!stage) return;

    if (step === 1) {
      const errs = validateSetup(form, lists.vessels, lists.ports);
      setErrors(errs);
      if (Object.keys(errs).length) {
        setCurrent(0);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    setNotice("");
    setAnalysisError("");
    const extra = stage.extra ? stage.extra(analysis) : {};
    setAnalysis((a) => {
      const next = { ...a };
      for (const [s, st] of Object.entries(STAGES)) if (Number(s) >= step) delete next[st.key];
      return next;
    });
    setStatuses((s) => s.map((v, i) => (i === 0 ? "done" : i === step ? "running" : i > step ? "pending" : v)));
    setCurrent(step);
    window.scrollTo({ top: 0, behavior: "smooth" });

    const controller = new AbortController();
    abortRef.current = controller;
    const snapshotForm = form;

    try {
      const res = await fetch(stage.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...toPayload(form), ...extra }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `${PLAN_STEPS[step].label} failed. Try again.`);

      setAnalysis((a) => ({ ...a, [stage.key]: data }));
      setStatuses((s) => s.map((v, i) => (i === step ? "done" : v)));
      if (step === 1) setAnalyzedSetup(snapshotForm);
      if (step === 4) setDataAgeHours(0);
    } catch (e) {
      if (e.name === "AbortError") {
        setStatuses((s) => s.map((v, i) => (i === step ? "pending" : v)));
        setCurrent(step - 1);
        return;
      }
      setAnalysisError(e.message || "Something went wrong. Try again.");
      setStatuses((s) => s.map((v, i) => (i === step ? "failed" : v)));
    } finally {
      abortRef.current = null;
    }
  };

  const cancelStage = () => abortRef.current?.abort();

  /* Continue */
  const continueNext = () => {
    if (current === 0) {
      if (analysis.ingest && !setupChanged) goTo(1);
      else runStage(1);
      return;
    }
    const nextStep = current + 1;
    const stage = STAGES[nextStep];
    if (stage) {
      if (analysis[stage.key]) goTo(nextStep);
      else runStage(nextStep);
      return;
    }
    if (current === SELECT_STEP && !selected) {
      setNotice("Select a route to continue.");
      return;
    }
    setStatuses((s) => s.map((v, i) => (i === current && v !== "done" ? "done" : v)));
    goTo(nextStep);
  };

  /* Save draft (create first time, update after). Returns the voyage id, or null. */
  const saveDraft = async ({ silent = false } = {}) => {
    if (!costOptions.length) {
      setNotice("Run the analysis up to Cost & ETA before saving.");
      return null;
    }
    if (setupChanged || readOnly) return null;

    setSaving(true);
    setSaveError("");
    try {
      const body = {
        ...toPayload(form),
        routes: costOptions.map((o) => ({ labels: o.labels, path: o.path, recommended: o.recommended, fallback: o.fallback })),
        selectedKey,
        decision: normDecision,
      };
      const isNew = !voyage?._id;
      const res = await fetch(isNew ? "/api/voyages" : `/api/voyages/${voyage._id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't save the draft.");

      setVoyage((v) => ({ ...(v || {}), ...data.voyage, editable: true }));
      setSavedSnapshot(snapshot);
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {}
      if (isNew) router.replace(`/planner/voyages/new?draft=${data.voyage._id}`, { scroll: false });
      if (!silent) setNotice(`Draft saved as ${data.voyage.voyageNo}.`);
      return data.voyage._id;
    } catch (e) {
      setSaveError(e.message || "Couldn't save the draft.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  /* Submit: save first if needed, then submit */
  const submitVoyage = async () => {
    if (!ready.ready || !confirmed || setupChanged || readOnly) return;
    if (tooOld) {
      setSaveError(`These routes are about ${dataAgeHours} hours old. Recalculate on Cost & ETA before submitting.`);
      return;
    }

    setSubmitting(true);
    setSaveError("");
    try {
      let id = voyage?._id;
      if (!id || unsaved) {
        id = await saveDraft({ silent: true });
        if (!id) return;
      }
      const res = await fetch(`/api/voyages/${id}/submit`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const missing = data.missing?.length ? ` Missing: ${data.missing.join("; ")}.` : "";
        throw new Error((data.error || "Couldn't submit the voyage.") + missing);
      }
      setVoyage((v) => ({ ...(v || {}), ...data.voyage, editable: false }));
      setStatuses(PLAN_STEPS.map(() => "done"));
      setCurrent(SUBMIT_STEP);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setSaveError(e.message || "Couldn't submit the voyage.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentStatus = statuses[current];
  const stepStatusText = currentStatus === "running" ? "Running…" : currentStatus === "failed" ? "Failed" : undefined;
  const nextStage = STAGES[current + 1];
  const continueLabel =
    current === 0
      ? analysis.ingest && !setupChanged
        ? "Continue"
        : "Continue: find nodes"
      : nextStage
      ? analysis[nextStage.key]
        ? "Continue"
        : `Continue: ${nextStage.next}`
      : current === SELECT_STEP
      ? "Continue: review & submit"
      : "Continue";

  /* ---------- Step content ---------- */
  let content;
  if (loadingDraft) {
    content = (
      <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-12 text-sm text-slate-500 shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-sea-500 border-r-transparent" />
        Opening draft…
      </div>
    );
  } else if (current === 0) {
    content = (
      <VoyageSetup
        value={form}
        onChange={updateField}
        errors={errors}
        vessels={lists.vessels}
        ports={lists.ports}
        loading={listsLoading}
        disabled={running || readOnly}
        today={today}
      />
    );
  } else if (STAGES[current] && (currentStatus === "running" || currentStatus === "failed")) {
    const tasks = STAGE_TASKS[current] || [{ icon: TbTools, label: `Running ${PLAN_STEPS[current].label}` }];
    const failed = currentStatus === "failed";
    content = (
      <div className="mx-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">
          {failed ? `${PLAN_STEPS[current].label} step stopped` : `Running ${PLAN_STEPS[current].label.toLowerCase()} step`}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {failed ? "Nothing was saved. Fix the issue or try again." : "Stay on this page. This usually takes a few seconds."}
        </p>
        <ul className="mt-6 flex flex-col gap-3">
          {tasks.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 rounded-md border border-slate-200 px-4 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-sea-100 text-sea-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex-1 text-sm text-slate-700">{label}</span>
              {failed ? (
                <span className="text-xs text-slate-400">Not finished</span>
              ) : (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-sea-500 border-r-transparent" />
              )}
            </li>
          ))}
        </ul>
        {failed && (
          <div role="alert" className="mt-6 flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
            <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {analysisError}
          </div>
        )}
      </div>
    );
  } else if (current === 1 && analysis.ingest) {
    content = <DataIngestion result={analysis.ingest} />;
  } else if (current === 2 && analysis.risk) {
    content = <RiskAssessment result={analysis.risk} />;
  } else if (current === 3 && analysis.routes) {
    content = <RouteGeneration result={analysis.routes} />;
  } else if (current === 4 && analysis.cost) {
    content = <CostEta result={analysis.cost} />;
  } else if (current === SELECT_STEP && analysis.cost) {
    content = (
      <RouteSelection
        costResult={analysis.cost}
        selectedKey={selectedKey}
        onSelect={setSelectedKey}
        decision={normDecision}
        onDecisionChange={setDecision}
        onSuggest={() => setDecision(suggestDecision(normDecision, selected, costOptions, analysis.cost.setup))}
        readiness={ready}
        disabled={readOnly}
      />
    );
  } else if (current === SUBMIT_STEP && analysis.cost) {
    content = (
      <SubmitReview
        costResult={analysis.cost}
        selected={selected}
        decision={normDecision}
        readiness={ready}
        confirmed={confirmed}
        onConfirm={setConfirmed}
        onBackToSelect={() => goTo(SELECT_STEP)}
        submittedVoyage={submitted ? voyage : null}
        disabled={readOnly || submitting}
      />
    );
  } else if (STAGES[current] && statuses[current] === "done" && voyage) {
    content = (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
          <TbRefresh className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-xl font-semibold text-slate-900">{PLAN_STEPS[current].label}</h2>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          Saved drafts keep the routes and costs, not the raw data and maps. Re-run the analysis to see this step again.
        </p>
        {!readOnly && (
          <Btn variant="secondary" icon={TbRefresh} className="mt-4" onClick={() => runStage(1)}>
            Re-run analysis
          </Btn>
        )}
      </div>
    );
  } else {
    content = (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-sea-50 text-sea-500">
          <TbTools className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-xl font-semibold text-slate-900">{PLAN_STEPS[current].label}</h2>
        <p className="mt-1 max-w-md text-sm text-slate-500">Complete the earlier steps first.</p>
      </div>
    );
  }

  /* ---------- Bottom action bar ---------- */
  const saveBtn = current >= FIRST_SAVE_STEP && !readOnly && (
    <Btn variant="secondary" icon={TbDeviceFloppy} onClick={() => saveDraft()} loading={saving && !submitting} disabled={setupChanged || !costOptions.length || submitting}>
      <span className="hidden sm:inline">{voyage?._id ? (unsaved ? "Save changes" : "Saved") : "Save draft"}</span>
      <span className="sm:hidden">Save</span>
    </Btn>
  );

  let actions;
  if (submitted || (readOnly && current === SUBMIT_STEP)) {
    actions = (
      <>
        <Link href="/planner" className="inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
          <TbArrowLeft className="h-4 w-4" aria-hidden="true" />
          Dashboard
        </Link>
        <Link href="/planner/voyages" className="inline-flex items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
          My Voyages
          <TbArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </>
    );
  } else if (current === 0) {
    actions = (
      <>
        <Link href="/planner" className="inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 transition-colors hover:bg-sea-50">
          <TbX className="h-4 w-4" aria-hidden="true" />
          Cancel
        </Link>
        <Btn variant="primary" iconRight={TbArrowRight} onClick={continueNext} disabled={listsLoading || !!listsError || loadingDraft || readOnly}>
          {continueLabel}
        </Btn>
      </>
    );
  } else if (running) {
    actions = (
      <>
        <span className="text-sm text-slate-500">{PLAN_STEPS[current].label} step in progress…</span>
        <Btn variant="secondary" icon={TbX} onClick={cancelStage}>
          Cancel
        </Btn>
      </>
    );
  } else if (currentStatus === "failed") {
    actions = (
      <>
        <Btn variant="ghost" icon={TbArrowLeft} onClick={() => goTo(current - 1)}>
          Back
        </Btn>
        <Btn variant="primary" icon={TbRefresh} onClick={() => runStage(current)}>
          Retry
        </Btn>
      </>
    );
  } else if (current === SUBMIT_STEP) {
    actions = (
      <>
        <Btn variant="ghost" icon={TbArrowLeft} onClick={() => goTo(SELECT_STEP)}>
          Back
        </Btn>
        <div className="flex gap-2">
          {saveBtn}
          <Btn
            variant="primary"
            icon={TbSend}
            onClick={submitVoyage}
            loading={submitting}
            disabled={!ready.ready || !confirmed || setupChanged || readOnly || tooOld}
          >
            Submit for approval
          </Btn>
        </div>
      </>
    );
  } else {
    const stage = STAGES[current];
    actions = (
      <>
        <Btn variant="ghost" icon={TbArrowLeft} onClick={() => goTo(current - 1)}>
          Back
        </Btn>
        <div className="flex gap-2">
          {stage && analysis[stage.key] && !readOnly && (
            <Btn variant="secondary" icon={TbRefresh} onClick={() => runStage(current)} disabled={setupChanged}>
              <span className="hidden sm:inline">{stage.rerun}</span>
              <span className="sm:hidden">Re-run</span>
            </Btn>
          )}
          {saveBtn}
          <Btn variant="primary" iconRight={TbArrowRight} onClick={continueNext} disabled={setupChanged || (current === SELECT_STEP && !selected)}>
            {continueLabel}
          </Btn>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">{voyage?.voyageNo ? `Plan a route · ${voyage.voyageNo}` : "Plan a route"}</h1>
          <p className="mt-1 text-base text-slate-500">Set up the voyage, review data and risk, compare routes, then decide and submit.</p>
        </div>
        {voyage ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
              submitted ? "bg-warning-soft text-warning-strong" : unsaved ? "bg-warning-soft text-warning-strong" : "bg-sea-100 text-sea-700"
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {submitted ? "Pending approval" : `${voyage.status} · ${unsaved ? "Unsaved changes" : `Saved ${timeAgo(voyage.updatedAt)}`}`}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            New voyage · Not saved yet
          </span>
        )}
      </div>

      {/* Stepper */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <Stepper steps={PLAN_STEPS} current={current} statuses={statuses} statusText={stepStatusText} onStepClick={running ? undefined : goTo} />
      </div>

      {/* Banners */}
      {readOnly && !submitted && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-slate-400 bg-slate-100 px-4 py-3 text-sm text-slate-700">
          <TbLock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          This voyage is {voyage.status} and can't be edited here.
        </div>
      )}

      {voyage?.status === "Rejected" && voyage.adminComment && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Rejected by Admin:</span> {voyage.adminComment}
          </span>
        </div>
      )}

      {listsError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{listsError}</span>
          <button
            type="button"
            onClick={loadLists}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-danger/30 bg-white px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft"
          >
            <TbRefresh className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {saveError && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {saveError}
        </div>
      )}

      {tooOld && !readOnly && !running && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
          <span className="flex items-center gap-2">
            <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />
            These routes were calculated about {dataAgeHours} hours ago. Recalculate before submitting.
          </span>
          <button type="button" onClick={() => runStage(4)} className="cursor-pointer font-semibold underline-offset-2 hover:underline">
            Recalculate
          </button>
        </div>
      )}

      {setupChanged && current !== 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-warning-strong">
          <span className="flex items-center gap-2">
            <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />
            You changed the setup, so these results are out of date. Go back to Setup and click Continue to redo them.
          </span>
          <button type="button" onClick={() => goTo(0)} className="cursor-pointer font-semibold underline-offset-2 hover:underline">
            Go to Setup
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-sea-500 bg-sea-50 px-4 py-3 text-sm text-sea-800">
          <TbInfoCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {notice}
        </div>
      )}

      {Object.values(errors).some(Boolean) && current === 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Fix the highlighted fields before you continue.
        </div>
      )}

      {/* Step content */}
      {content}

      {/* Sticky action bar */}
      <div className="sticky bottom-0 z-[1000] -mx-4 border-t border-slate-200 bg-white px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">{actions}</div>
      </div>
    </div>
  );
}