"use client";
import { useState } from "react";
import { TbCircleCheck } from "react-icons/tb";
import { cn } from "@/lib/format";
import VesselsTab from "@/components/admin/master/VesselsTab";
import NodesTab from "@/components/admin/master/NodesTab";
import LanesTab from "@/components/admin/master/LanesTab";

const TABS = [
  ["vessels", "Vessels"],
  ["points", "Ports & points"],
  ["lanes", "Lanes & canals"],
];

export default function MasterDataPage() {
  const [tab, setTab] = useState("vessels");
  const [notice, setNotice] = useState("");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-sea-900">Master Data</h1>
        <p className="mt-1 text-base text-slate-500">Vessels, ports, sea points and lanes used for route planning.</p>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setNotice("");
            }}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
              tab === key ? "border-sea-500 text-sea-700" : "border-transparent text-slate-500 hover:text-sea-700"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-md border-l-4 border-success bg-success-soft px-4 py-3 text-sm text-success">
          <TbCircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
        </div>
      )}

      {tab === "vessels" && <VesselsTab onNotice={setNotice} />}
      {tab === "points" && <NodesTab onNotice={setNotice} />}
      {tab === "lanes" && <LanesTab onNotice={setNotice} />}
    </div>
  );
}