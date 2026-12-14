"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    remember: false,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
    if (fieldErrors[name]) setFieldErrors({ ...fieldErrors, [name]: "" });
  };

  const validate = () => {
    const errs = {};
    if (form.password.length < 6) errs.password = "Password must be at least 6 characters";
    if (form.confirmPassword !== form.password) errs.confirmPassword = "Passwords do not match";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setLoading(true);
    try {
      const { name, email, password, remember } = form; // confirmPassword is NOT sent
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, remember }),
      });
      const data = await res.json().catch(() => ({ error: "Server error. Please try again." }));
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      router.push("/planner");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (hasError = false) =>
    "w-full rounded-md border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 " +
    "transition focus:outline-none focus:ring-4 disabled:bg-slate-100 disabled:text-slate-500 " +
    (hasError
      ? "border-danger focus:border-danger focus:ring-danger/20"
      : "border-slate-300 focus:border-sea-500 focus:ring-sea-500/20");

  const allFilled = form.name && form.email && form.password && form.confirmPassword;
  const showMatch = form.confirmPassword && form.confirmPassword === form.password && !fieldErrors.confirmPassword;

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Brand panel (large screens) */}
      <div className="hidden w-1/2 flex-col justify-between bg-sea-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-md bg-sea-500 text-base font-bold">V</div>
          <span className="text-lg font-semibold">Voyage Ops</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-bold leading-tight">Start planning smarter voyages.</h1>
          <p className="mt-4 text-base text-sea-200">
            Compare the fastest, safest and cheapest routes, test disruptions before they happen, and
            send your plan for approval in one flow.
          </p>
        </div>

        <p className="text-xs text-sea-300">© {new Date().getFullYear()} Voyage Ops</p>
      </div>

      {/* Form panel */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-md bg-sea-500 text-base font-bold text-white">V</div>
            <span className="text-lg font-semibold text-sea-900">Voyage Ops</span>
          </div>

          <h2 className="text-2xl font-bold text-sea-900">Create your account</h2>
          <p className="mt-1 text-base text-slate-500">New accounts start with the Planner role.</p>

          <form
            onSubmit={onSubmit}
            noValidate
            className="mt-8 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            {/* Name */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="name" className="text-sm font-medium text-slate-700">
                Full name<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="name"
                name="name"
                placeholder="Your name"
                autoComplete="name"
                value={form.name}
                onChange={onChange}
                disabled={loading}
                required
                className={inputClass()}
              />
            </div>

            {/* Email */}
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
                className={inputClass()}
              />
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">
                Password<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="Create a password"
                autoComplete="new-password"
                value={form.password}
                onChange={onChange}
                disabled={loading}
                required
                aria-invalid={!!fieldErrors.password}
                className={inputClass(!!fieldErrors.password)}
              />
              {fieldErrors.password ? (
                <span className="text-xs text-danger">{fieldErrors.password}</span>
              ) : (
                <span className="text-xs text-slate-500">Minimum 6 characters</span>
              )}
            </div>

            {/* Confirm password */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmPassword" className="text-sm font-medium text-slate-700">
                Confirm password<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                placeholder="Re-enter your password"
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={onChange}
                disabled={loading}
                required
                aria-invalid={!!fieldErrors.confirmPassword}
                className={inputClass(!!fieldErrors.confirmPassword)}
              />
              {fieldErrors.confirmPassword ? (
                <span className="text-xs text-danger">{fieldErrors.confirmPassword}</span>
              ) : (
                showMatch && <span className="text-xs text-success">Passwords match</span>
              )}
            </div>

            {/* Remember me */}
            <label htmlFor="remember" className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-700">
              <input
                id="remember"
                name="remember"
                type="checkbox"
                checked={form.remember}
                onChange={onChange}
                disabled={loading}
                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-sea-500 focus:outline-none focus:ring-4 focus:ring-sea-500/20"
              />
              Remember me for 30 days
            </label>

            {error && (
              <div role="alert" className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !allFilled}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sea-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              )}
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-sea-500 hover:text-sea-600 hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}