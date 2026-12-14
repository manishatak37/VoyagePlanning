import { REASON_OPTIONS, MITIGATION_OPTIONS, routeName } from "@/lib/pipeline/tradeoffs";
import { cn } from "@/lib/format";

const labelOf = (list, v) => list.find((o) => o.value === v)?.label || v;
const STATUS = {
  nogo: ["bg-danger-soft text-danger", "No-go"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
};

function Block({ title, children }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

export default function DecisionView({ decision, missesDeadline }) {
  const d = decision || {};
  const reasons = d.reasons || [];
  const risks = d.risksAccepted || [];
  const alts = d.alternativesRejected || [];

  return (
    <div className="flex flex-col gap-5">
      <Block title="Summary">
        <p className="text-sm text-slate-900">{d.summary || <span className="text-slate-400">No summary</span>}</p>
      </Block>

      <Block title="Why this route">
        <div className="flex flex-wrap gap-1.5">
          {reasons.length ? (
            reasons.map((r) => (
              <span key={r} className="rounded-full bg-sea-100 px-2.5 py-1 text-xs font-semibold leading-none text-sea-700">
                {labelOf(REASON_OPTIONS, r)}
              </span>
            ))
          ) : (
            <span className="text-sm text-slate-400">—</span>
          )}
        </div>
        {d.details && <p className="mt-2 text-sm text-slate-700">{d.details}</p>}
      </Block>

      <Block title="Risks accepted">
        {risks.length === 0 ? (
          <p className="text-sm text-slate-500">No flagged points on this route.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {risks.map((r) => {
              const [cls, label] = STATUS[r.status] || STATUS.caution;
              return (
                <li key={r.ref || r.name} className="rounded-md border border-slate-200 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{label}</span>
                    <span className="text-sm font-medium text-slate-900">{r.name}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">
                    {r.mitigations?.length ? (
                      r.mitigations.map((m) => labelOf(MITIGATION_OPTIONS, m)).join(", ")
                    ) : (
                      <span className="font-medium text-danger">No mitigation given</span>
                    )}
                    {r.note ? ` · ${r.note}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Block>

      {alts.length > 0 && (
        <Block title="Routes not chosen">
          <ul className="flex flex-col gap-1.5">
            {alts.map((a) => (
              <li key={a.routeKey} className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">{routeName(a)}:</span>{" "}
                {a.reason || <span className="text-slate-400">no reason given</span>}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {missesDeadline && (
        <Block title="Deadline impact">
          <p className="text-sm text-slate-700">
            Customer informed: <span className="font-medium">{d.deadline?.customerInformed || "—"}</span>
            {d.deadline?.note ? ` · ${d.deadline.note}` : ""}
          </p>
        </Block>
      )}

      {d.assumptions && (
        <Block title="Assumptions and notes">
          <p className="text-sm text-slate-700">{d.assumptions}</p>
        </Block>
      )}
    </div>
  );
}