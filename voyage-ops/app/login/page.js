"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({ error: "Server error. Please try again." }));
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      router.push(data.user?.role === "Admin" ? "/admin" : "/planner");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 " +
    "placeholder:text-slate-400 transition focus:border-sea-500 focus:outline-none " +
    "focus:ring-4 focus:ring-sea-500/20 disabled:bg-slate-100 disabled:text-slate-500";

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Brand panel (large screens) */}
      <div className="hidden w-1/2 flex-col justify-between bg-sea-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-md bg-sea-500 text-base font-bold">V</div>
          <span className="text-lg font-semibold">Voyage Ops</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-bold leading-tight">
            Plan routes that adapt before the sea does.
          </h1>
          <p className="mt-4 text-base text-sea-200">
            Risk-aware voyage planning with live re-routing, cost impact and approval in one place.
          </p>
        </div>

        <p className="text-xs text-sea-300">©S Voyage Ops</p>
      </div>

      {/* Form panel */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-md bg-sea-500 text-base font-bold text-white">V</div>
            <span className="text-lg font-semibold text-sea-900">Voyage Ops</span>
          </div>

          <h2 className="text-2xl font-bold text-sea-900">Welcome back</h2>
          <p className="mt-1 text-base text-slate-500">Log in to continue to your dashboard.</p>

          <form
            onSubmit={onSubmit}
            className="mt-8 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">
                Email<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="you@company.com"
                autoComplete="email"
                value={form.email}
                onChange={onChange}
                disabled={loading}
                required
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">
                Password<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={form.password}
                onChange={onChange}
                disabled={loading}
                required
                className={inputClass}
              />
            </div>

            {error && (
              <div role="alert" className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sea-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              )}
              {loading ? "Logging in..." : "Log in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            No account?{" "}
            <Link href="/register" className="font-semibold text-sea-500 hover:text-sea-600 hover:underline">
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}