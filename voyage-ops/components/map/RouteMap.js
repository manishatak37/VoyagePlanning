"use client";
import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, CircleMarker, Marker, Polyline, Polygon, Popup, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const fmtUTC = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  return `${x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })}, ${x.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
};

// Theme classes on Leaflet SVG shapes (CSS overrides Leaflet's default colours)
const DATA_FILL = { fresh: "fill-sea-500", cached: "fill-sea-300", stale: "fill-warning", failed: "fill-danger" };
const STATUS_FILL = { clear: "fill-success", caution: "fill-warning", avoid: "fill-risk-high", nogo: "fill-danger" };
const STATUS_STROKE = { clear: "stroke-success", caution: "stroke-warning", avoid: "stroke-risk-high", nogo: "stroke-danger" };
const STATUS_BG = { clear: "bg-success", caution: "bg-warning", avoid: "bg-risk-high", nogo: "bg-danger" };
const STATUS_TEXT = {
  clear: ["bg-success-soft text-success", "Clear"],
  caution: ["bg-warning-soft text-warning-strong", "Caution"],
  avoid: ["bg-risk-high-soft text-risk-high", "Avoid if possible"],
  nogo: ["bg-danger-soft text-danger", "No-go"],
};
const ZONE_CLASS = {
  Piracy: "fill-risk-high stroke-risk-high",
  Conflict: "fill-danger stroke-danger",
  Storm: "fill-danger stroke-danger",
  Restricted: "fill-danger stroke-danger",
  Congestion: "fill-warning stroke-warning",
};
const SOURCE_LABEL = { forecast: "Forecast", seasonal: "Seasonal estimate", mixed: "Forecast + seasonal" };
const DATA_LABEL = { fresh: "Fresh data", cached: "From cache", stale: "Older data", failed: "No data" };

function diamondIcon(colorClass) {
  return L.divIcon({
    className: "",
    html: `<span class="block h-3.5 w-3.5 rotate-45 rounded-[2px] border-2 border-white shadow-sm ${colorClass}"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -8],
  });
}

function FitBounds({ points }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [30, 30] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function NodePopup({ n }) {
  const w = n.weatherAtEta;
  const st = n.riskStatus ? STATUS_TEXT[n.riskStatus] : null;
  return (
    <div className="min-w-[210px] text-sm">
      <p className="font-semibold text-slate-900">{n.name}</p>
      <p className="text-xs text-slate-500">
        {n.code} · {n.type}
        {n.region ? ` · ${n.region}` : ""}
      </p>

      {st && <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${st[0]}`}>{st[1]}</span>}

      {n.status === "closed" && !n.riskStatus && (
        <p className="mt-1 text-xs font-semibold text-danger">Closed{n.closedReason ? `: ${n.closedReason}` : ""}</p>
      )}

      {n.inCorridor ? (
        <div className="mt-2 flex flex-col gap-0.5 text-xs text-slate-700">
          <p>
            <span className="text-slate-500">Arrive ~ </span>
            {fmtUTC(n.eta)}
          </p>
          {w ? (
            <>
              <p>
                <span className="text-slate-500">Waves: </span>
                {w.waveHeightM != null ? `${w.waveHeightM} m` : "n/a (coastal)"}
                <span className="text-slate-500"> · Wind: </span>
                {w.windSpeedKn != null ? `${w.windSpeedKn} kn` : "n/a"}
              </p>
              <p className="text-slate-500">{SOURCE_LABEL[w.source] || w.source}</p>
            </>
          ) : (
            !n.isEndpoint && <p className="text-danger">No weather at arrival time</p>
          )}
          {n.dataStatus && !n.riskStatus && <p className="text-slate-500">{DATA_LABEL[n.dataStatus]}</p>}
          {n.reasons?.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {n.reasons.map((r) => (
                <li key={r.text} className={r.status === "info" ? "text-slate-500" : "text-slate-800"}>
                  {r.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="mt-1 text-xs text-slate-500">Outside the corridor for this voyage</p>
      )}
    </div>
  );
}

/**
 * Reusable sea map.
 * nodes:  [{ code, name, type, lat, lng, inCorridor, isEndpoint, status, dataStatus, riskStatus, reasons, eta, weatherAtEta }]
 * edges:  [{ from, to, type, name, active, inCorridor, riskStatus, geometry }]
 * zones:  [{ name, type, severity, polygon: [[lat,lng]] }]
 * routes: [{ key, path: [codes], className, weight }]   (step 4)
 * colorBy: "data" (step 2) | "status" (step 3+)
 */
export default function RouteMap({ nodes = [], edges = [], zones = [], routes = [], colorBy = "data", className = "h-full w-full" }) {
  const byCode = useMemo(() => Object.fromEntries(nodes.map((n) => [n.code, n])), [nodes]);
  const focus = useMemo(() => {
    const c = nodes.filter((n) => n.inCorridor);
    return (c.length ? c : nodes).map((n) => [n.lat, n.lng]);
  }, [nodes]);

  const icons = useMemo(
    () => ({
      corridor: diamondIcon("bg-sea-700"),
      outside: diamondIcon("bg-slate-400"),
      clear: diamondIcon(STATUS_BG.clear),
      caution: diamondIcon(STATUS_BG.caution),
      avoid: diamondIcon(STATUS_BG.avoid),
      nogo: diamondIcon(STATUS_BG.nogo),
    }),
    []
  );

  return (
    <MapContainer center={[20, 30]} zoom={3} minZoom={2} scrollWheelZoom className={className}>
      <TileLayer
        url={`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png${KEY ? `?key=${KEY}` : ""}`}
        subdomains="abcd"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      <FitBounds points={focus} />

      {zones.map((z) => (
        <Polygon
          key={z._id || z.name}
          positions={z.polygon}
          pathOptions={{ className: ZONE_CLASS[z.type] || "fill-danger stroke-danger", fillOpacity: 0.12, weight: 1.5 }}
        >
          <Tooltip sticky>
            {z.name} · {z.type} · severity {z.severity}
          </Tooltip>
        </Polygon>
      ))}

      {edges.map((e) => {
        const a = byCode[e.from];
        const b = byCode[e.to];
        if (!a || !b) return null;
        const special = e.type !== "sea";
        const byStatus = colorBy === "status" && e.inCorridor && e.riskStatus;

        let cls;
        if (!e.active) cls = "stroke-danger";
        else if (byStatus) cls = STATUS_STROKE[e.riskStatus];
        else if (e.inCorridor) cls = special ? "stroke-sea-700" : "stroke-sea-400";
        else cls = "stroke-slate-300";

        const dashed = !e.active || (byStatus && e.riskStatus === "nogo");
        return (
          <Polyline
            key={`${e.from}-${e.to}`}
            positions={e.geometry || [[a.lat, a.lng], [b.lat, b.lng]]}
            pathOptions={{ className: cls, weight: special ? 4 : e.inCorridor ? 3 : 1.5, dashArray: dashed ? "6 6" : undefined, opacity: 1 }}
          >
            {(special || !e.active || (byStatus && e.riskStatus !== "clear")) && (
              <Tooltip sticky>
                {e.name || `${a.name} → ${b.name}`}
                {!e.active ? " · closed" : byStatus ? ` · ${STATUS_TEXT[e.riskStatus][1]}` : ""}
              </Tooltip>
            )}
          </Polyline>
        );
      })}

      {routes.map((r) => (
        <Polyline
          key={r.key}
          positions={r.path.map((c) => byCode[c]).filter(Boolean).map((n) => [n.lat, n.lng])}
          pathOptions={{
            className: r.className || "stroke-sea-600",
            weight: r.weight || 5,
            opacity: r.faded ? 0.35 : 0.95,
            dashArray: r.dashArray,
          }}
          eventHandlers={r.onClick ? { click: r.onClick } : undefined}
        >
          {r.label && <Tooltip sticky>{r.label}</Tooltip>}
        </Polyline>
      ))}

      {nodes.map((n) => {
        if (n.isEndpoint) {
          return (
            <CircleMarker key={n.code} center={[n.lat, n.lng]} radius={9} pathOptions={{ className: "fill-sea-900 stroke-white", fillOpacity: 1, weight: 3 }}>
              <Tooltip permanent direction="top" offset={[0, -10]}>
                {n.name}
              </Tooltip>
              <Popup>
                <NodePopup n={n} />
              </Popup>
            </CircleMarker>
          );
        }

        const statusMode = colorBy === "status" && n.inCorridor && n.riskStatus;

        if (n.type === "chokepoint") {
          const icon = statusMode
            ? icons[n.riskStatus]
            : n.status === "closed"
              ? icons.nogo
              : n.inCorridor
                ? icons.corridor
                : icons.outside;
          return (
            <Marker key={n.code} position={[n.lat, n.lng]} icon={icon}>
              <Popup>
                <NodePopup n={n} />
              </Popup>
            </Marker>
          );
        }

        const fill = !n.inCorridor
          ? "fill-slate-300"
          : statusMode
            ? STATUS_FILL[n.riskStatus]
            : n.status === "closed"
              ? "fill-danger"
              : DATA_FILL[n.dataStatus] || "fill-slate-300";

        return (
          <CircleMarker
            key={n.code}
            center={[n.lat, n.lng]}
            radius={n.inCorridor ? 5.5 : 3}
            pathOptions={{ className: `${fill} stroke-white`, fillOpacity: 1, weight: 1.5 }}
          >
            <Popup>
              <NodePopup n={n} />
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}