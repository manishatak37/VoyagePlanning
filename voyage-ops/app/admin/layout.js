import { Suspense } from "react";
import TopBar from "@/components/layout/TopBar";
import { adminTabs } from "@/components/layout/navConfig";

export default function AdminLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
        <TopBar tabs={adminTabs} roleLabel="Admin" homeHref="/admin" />
      </Suspense>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
          {children}
        </Suspense>
      </main>
    </div>
  );
}