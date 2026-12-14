import TopBar from "@/components/layout/TopBar";
import { plannerTabs } from "@/components/layout/navConfig";

export const metadata = { title: "Planner · Voyage Ops" };

export default function PlannerLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <TopBar tabs={plannerTabs} roleLabel="Planner" homeHref="/planner" />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}