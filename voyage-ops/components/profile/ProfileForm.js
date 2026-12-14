"use client";
import { useEffect, useState } from "react";
import { TbCircleCheck, TbAlertTriangle } from "react-icons/tb";
import { fmtDateTime } from "@/lib/format";

const inputCls =
  "mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20 disabled:bg-slate-50 disabled:text-slate-500";

function Msg({ ok, text }) {
  if (!text) return null;
  return (
    <p className={`mt-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm ${ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
      {ok ? <TbCircleCheck className="h-4 w-4" aria-hidden="true" /> : <TbAlertTriangle className="h-4 w-4" aria-hidden="true" />} {text}
    </p>
  );
}

export default function ProfileForm() {
  const [me, setMe] = useState(null);
  const [name, setName] = useState("");
  const [nameMsg, setNameMsg] = useState(null);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((d) => {
        setMe(d.user);
        setName(d.user?.name || "");
      })
      .catch(() => {});
  }, []);

  const send = async (body) => {
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "Couldn't save");
    return d;
  };

  const saveName = async () => {
    setBusy("name");
    setNameMsg(null);
    try {
      await send({ name });
      setNameMsg({ ok: true, text: "Name saved. It shows in the top bar after you refresh." });
    } catch (e) {
      setNameMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  const savePassword = async () => {
    setPwMsg(null);
    if (pw.next !== pw.confirm) return setPwMsg({ ok: false, text: "New passwords don't match" });
    setBusy("pw");
    try {
      await send({ currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      setPwMsg({ ok: true, text: "Password updated." });
    } catch (e) {
      setPwMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  if (!me) return <div className="h-64 animate-pulse rounded-xl bg-white" />;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-sea-900">My profile</h1>
        <p className="mt-1 text-base text-slate-500">
          Member since {fmtDateTime(me.createdAt)}
          {me.lastLoginAt ? ` · last login ${fmtDateTime(me.lastLoginAt)}` : ""}
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Details</h2>
        <label className="mt-4 block">
          <span className="text-sm font-medium text-slate-700">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputCls} />
        </label>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <input value={me.email} disabled className={inputCls} />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Role</span>
            <input value={me.role} disabled className={inputCls} />
          </label>
        </div>
        <button
          type="button"
          onClick={saveName}
          disabled={busy === "name" || name.trim() === me.name}
          className="mt-4 cursor-pointer rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === "name" ? "Saving…" : "Save name"}
        </button>
        <Msg {...(nameMsg || {})} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Change password</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ["current", "Current password"],
            ["next", "New password"],
            ["confirm", "Confirm new"],
          ].map(([k, label]) => (
            <label key={k} className="block">
              <span className="text-sm font-medium text-slate-700">{label}</span>
              <input type="password" value={pw[k]} onChange={(e) => setPw((p) => ({ ...p, [k]: e.target.value }))} autoComplete={k === "current" ? "current-password" : "new-password"} className={inputCls} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">At least 8 characters.</p>
        <button
          type="button"
          onClick={savePassword}
          disabled={busy === "pw" || !pw.current || !pw.next}
          className="mt-4 cursor-pointer rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === "pw" ? "Updating…" : "Update password"}
        </button>
        <Msg {...(pwMsg || {})} />
      </section>
    </div>
  );
}