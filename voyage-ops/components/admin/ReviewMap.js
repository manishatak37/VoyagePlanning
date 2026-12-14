"use client";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, Polygon } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const TILE_URL = `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png${KEY ? `?key=${KEY}` : ""}`;
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

// routes:   [{ key, coords: [[lat,lng],…], color, chosen, label }]
// markers:  [{ key, lat, lng, color, label, size }]
// polygons: [{ key, coords: [[lat,lng],…], color, label }]
export default function ReviewMap({ routes = [], markers = [], polygons = [] }) {
  // Draw only after the page is really on screen (avoids the "appendChild" error)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    return () => setReady(false);
  }, []);

  const bounds = useMemo(() => {
    const all = [...routes.flatMap((r) => r.coords), ...markers.map((m) => [m.lat, m.lng]), ...polygons.flatMap((p) => p.coords)].filter(
      (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
    );
    if (!all.length) return null;
    const lats = all.map((p) => p[0]);
    const lngs = all.map((p) => p[1]);
    return [
      [Math.min(...lats) - 2, Math.min(...lngs) - 2],
      [Math.max(...lats) + 2, Math.max(...lngs) + 2],
    ];
  }, [routes, markers, polygons]);

  if (!bounds) {
    return <div className="grid h-96 place-items-center rounded-xl bg-sea-50 text-sm text-slate-500">No map data</div>;
  }
  if (!ready) return <div className="h-96 animate-pulse rounded-xl bg-sea-50" />;

  // New area → brand-new map (MapContainer can't change its bounds after it's created)
  const mapKey = bounds.flat().map((n) => n.toFixed(2)).join(",");
  const ordered = [...routes].sort((a, b) => Number(a.chosen) - Number(b.chosen)); // chosen on top

  return (
    <MapContainer key={mapKey} bounds={bounds} scrollWheelZoom={false} className="h-96 w-full rounded-xl" style={{ zIndex: 0 }}>
      <TileLayer url={TILE_URL} subdomains="abcd" attribution={ATTRIBUTION} />
      {polygons.map((p) => (
        <Polygon key={p.key} positions={p.coords} pathOptions={{ color: p.color, weight: 2, fillOpacity: 0.15 }}>
          <Tooltip sticky>{p.label}</Tooltip>
        </Polygon>
      ))}
      {ordered.map((r) =>
        r.coords.length > 1 ? (
          <Polyline
            key={r.key}
            positions={r.coords}
            pathOptions={{ color: r.color, weight: r.chosen ? 5 : 3, opacity: r.chosen ? 1 : 0.45, dashArray: r.chosen ? null : "6 8" }}
          >
            <Tooltip sticky>{r.label}</Tooltip>
          </Polyline>
        ) : null
      )}
      {markers.map((m) => (
        <CircleMarker
          key={m.key}
          center={[m.lat, m.lng]}
          radius={m.size || 6}
          pathOptions={{ color: "#ffffff", weight: 2, fillColor: m.color, fillOpacity: 1 }}
        >
          <Tooltip>{m.label}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}