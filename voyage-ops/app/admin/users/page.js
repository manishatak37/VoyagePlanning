"use client";
import { useCallback, useEffect, useState } from "react";
import { TbPlus, TbX, TbAlertTriangle, TbCircleCheck, TbSearch } from "react-icons/tb";
import { cn, timeAgo } from "@/lib/format";

const inputCls = (err) =>
  cn(
    "mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 text-sm outline-none focus:ring-4",
    err ? "border-danger focus:ring-danger/20" : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20"
  );
const EMPTY = { name: "", email: "", role: "Planner", password: "" };

/* Add / edit popup */
function UserDialog({ user, onClose, onSaved }) {
  const isNew = !user;
  const [f, setF] = useState(isNew ? EMPTY : { name: user.name, email: user.email, role: user.role, password: "", isActive: user.isActive });
  const [fields, setFields] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    setFields((e) => ({ ...e, [k]: "" }));
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = isNew ? f : { name: f.name, role: f.role, isActive: f.isActive, ...(f.password ? { password: f.password } : {}) };
      const res = await fetch(isNew ? "/api/admin/users" : `/api/admin/users/${user._id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFields(d.fields || {});
        throw new Error(d.error || "Couldn't save");
      }
      onSaved(isNew ? `${f.name} added. Share the temporary password with them; they can change it on their Profile page.` : `${f.name} updated.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] grid place-items-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{isNew ? "Add user" : `Edit ${user.name}`}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <TbX className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-col gap-4 px-6 py-5">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Name</span>
            <input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls(fields.name)} />
            {fields.name && <span className="mt-1 block text-xs text-danger">{fields.name}</span>}
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <input value={f.email} onChange={(e) => set("email", e.target.value)} disabled={!isNew} className={cn(inputCls(fields.email), !isNew && "bg-slate-50 text-slate-500")} />
            {fields.email && <span className="mt-1 block text-xs text-danger">{fields.email}</span>}
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Role</span>
            <select value={f.role} onChange={(e) => set("role", e.target.value)} className={cn(inputCls(fields.role), "cursor-pointer")}>
              <option value="Planner">Planner</option>
              <option value="Admin">Admin</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">{isNew ? "Temporary password" : "Reset password (optional)"}</span>
            <input type="text" value={f.password} onChange={(e) => set("password", e.target.value)} placeholder={isNew ? "At least 8 characters" : "Leave empty to keep"} className={inputCls(fields.password)} />
            {fields.password && <span className="mt-1 block text-xs text-danger">{fields.password}</span>}
          </label>
          {!isNew && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 accent-sea-500" />
              Active (can log in)
            </label>
          )}
          {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-md px-4 py-2.5 text-sm font-semibold text-sea-700 hover:bg-sea-50">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={busy} className="cursor-pointer rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
            {busy ? "Saving…" : isNew ? "Add user" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // null | "new" | user
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load users");
      setUsers(d.users || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = users.filter((u) => !q.trim() || `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sea-900">Users</h1>
          <p className="mt-1 text-base text-slate-500">Add Planners and Admins, change roles, or turn off access.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDialog("new");
            setNotice("");
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600"
        >
          <TbPlus className="h-4 w-4" aria-hidden="true" /> Add user
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          <TbAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      <label className="relative sm:w-80">
        <TbSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, role…" className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-sea-500 focus:ring-4 focus:ring-sea-500/20" />
      </label>

      {loading && !users.length ? (
        <div className="h-48 animate-pulse rounded-xl bg-white" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-sea-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last login</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((u) => (
                <tr key={u._id} className={cn(!u.isActive && "text-slate-400")}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", u.role === "Admin" ? "bg-sea-700 text-white" : "bg-sea-100 text-sea-700")}>{u.role}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", u.isActive ? "bg-success-soft text-success" : "bg-slate-100 text-slate-500")}>
                      {u.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setDialog(u);
                        setNotice("");
                      }}
                      className="cursor-pointer text-sm font-semibold text-sea-600 hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <UserDialog
          user={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
          onSaved={(msg) => {
            setDialog(null);
            setNotice(msg);
            load();
          }}
        />
      )}
    </div>
  );
}