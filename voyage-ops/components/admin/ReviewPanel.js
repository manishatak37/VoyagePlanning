"use client";
import { useState } from "react";
import { TbCheck, TbX, TbAlertTriangle } from "react-icons/tb";
import { cn } from "@/lib/format";

const MIN = 10;

export default function ReviewPanel({ voyageNo, onReview, busy, error, title = "Your review", approveText, rejectText }) {
  const [comment, setComment] = useState("");
  const [tried, setTried] = useState(false);
  const len = comment.trim().length;
  const rejectOk = len >= MIN;

    const act = (outcome) => {
    if (outcome === "Rejected" && !rejectOk) {
      setTried(true);
      return;
    }
    const msg =
      outcome === "Approved"
        ? approveText || `Approve ${voyageNo}? The Planner can then start the voyage.`
        : rejectText || `Reject ${voyageNo}? It goes back to the Planner to fix.`;
    if (window.confirm(msg)) onReview(outcome, comment.trim());
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-900">Your review</h3>
      <p className="mt-1 text-sm text-slate-500">Comment is optional to approve, required to reject.</p>

      <label htmlFor="review-comment" className="mt-4 block text-sm font-medium text-slate-700">
        Comment
      </label>
      <textarea
        id="review-comment"
        rows={5}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        disabled={busy}
        maxLength={1000}
        placeholder="e.g. Approved. Keep the armed guards through the Gulf of Aden."
        className={cn(
          "mt-1.5 w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-4",
          tried && !rejectOk ? "border-danger focus:ring-danger/20" : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20"
        )}
      />
      <div className="mt-1 flex justify-between text-xs">
        <span className={tried && !rejectOk ? "text-danger" : "text-slate-400"}>
          {tried && !rejectOk ? `Write at least ${MIN} characters to reject.` : " "}
        </span>
        <span className="text-slate-400">{len}/1000</span>
      </div>

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => act("Rejected")}
          disabled={busy}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-danger/40 bg-white px-4 py-2.5 text-sm font-semibold text-danger hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          <TbX className="h-4 w-4" aria-hidden="true" /> Reject
        </button>
        <button
          type="button"
          onClick={() => act("Approved")}
          disabled={busy}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-success px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <TbCheck className="h-4 w-4" aria-hidden="true" />}
          Approve
        </button>
      </div>
    </div>
  );
}