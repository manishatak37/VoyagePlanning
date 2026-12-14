"use client";
import { useState } from "react";
import { MapContainer, TileLayer, Rectangle, CircleMarker, Tooltip, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const TILE_URL = `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png${KEY ? `?key=${KEY}` : ""}`;
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
const r2 = (n) => Math.round(n * 100) / 100;

function ClickCatcher({ onClick }) {
  useMapEvents({ click: (e) => onClick(e.latlng) });
  return null;
}

// value: { south, west, north, east } | null
export default function AreaPicker({ value, onChange, points = [], color = "#dc2626" }) {
  const [first, setFirst] = useState(null);

  const handle = (ll) => {
    const lng = Math.max(-180, Math.min(180, ll.lng));
    if (!first) {
      setFirst({ lat: ll.lat, lng });
      onChange(null);
      return;
    }
    onChange({
      south: r2(Math.min(first.lat, ll.lat)),
      north: r2(Math.max(first.lat, ll.lat)),
      west: r2(Math.min(first.lng, lng)),
      east: r2(Math.max(first.lng, lng)),
    });
    setFirst(null);
  };

  return (
    <div>
      <MapContainer center={[18, 55]} zoom={3} scrollWheelZoom className="h-80 w-full cursor-crosshair rounded-lg" style={{ zIndex: 0 }}>
        <TileLayer url={TILE_URL} subdomains="abcd" attribution={ATTRIBUTION} />
        <ClickCatcher onClick={handle} />
        {points.map((p) => (
          <CircleMarker key={p.code} center={[p.lat, p.lng]} radius={3} pathOptions={{ color: "#0c4a6e", weight: 1, fillOpacity: 0.8 }}>
            <Tooltip>{p.name}</Tooltip>
          </CircleMarker>
        ))}
        {first && <CircleMarker center={[first.lat, first.lng]} radius={6} pathOptions={{ color, fillOpacity: 1 }} />}
        {value && (
          <Rectangle
            bounds={[
              [value.south, value.west],
              [value.north, value.east],
            ]}
            pathOptions={{ color, weight: 2, fillOpacity: 0.15 }}
          />
        )}
      </MapContainer>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-slate-600">
          {first
            ? "Now click the opposite corner."
            : value
            ? `Box: ${value.south}° to ${value.north}° lat, ${value.west}° to ${value.east}° lon`
            : "Click one corner of the area, then the opposite corner."}
        </span>
        {(value || first) && (
          <button
            type="button"
            onClick={() => {
              setFirst(null);
              onChange(null);
            }}
            className="cursor-pointer font-semibold text-sea-600 hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}