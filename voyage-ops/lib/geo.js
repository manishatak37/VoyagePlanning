export const EARTH_RADIUS_NM = 3440.065;
const HOUR_MS = 3600 * 1000;

// Great-circle distance between two [lon, lat] points, in nautical miles
export function haversineNm([lon1, lat1], [lon2, lat2]) {
  const r = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(lat2 - lat1) / 2) ** 2 +
    Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(h)) * EARTH_RADIUS_NM;
}

// GeoJSON [lon, lat] → Leaflet [lat, lng]
export const toLatLng = ([lon, lat]) => [lat, lon];

export const addHours = (d, h) => new Date(new Date(d).getTime() + h * HOUR_MS);

export const addYears = (d, y) => {
  const x = new Date(d);
  x.setUTCFullYear(x.getUTCFullYear() + y);
  return x;
};

export const startOfUTCDay = (d) => {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
};

export const floorToHours = (d, step) => {
  const ms = step * HOUR_MS;
  return new Date(Math.floor(new Date(d).getTime() / ms) * ms);
};

export const minDate = (a, b) => (a < b ? a : b);
export const maxDate = (a, b) => (a > b ? a : b);

// "2026-12-25T06:00" (same format Open-Meteo returns with timezone=GMT)
export const isoHour = (d) => new Date(d).toISOString().slice(0, 16);
// "2026-12-25"
export const isoDate = (d) => new Date(d).toISOString().slice(0, 10);


// Is a [lon, lat] point inside a polygon ring [[lon, lat], ...]?  (ray casting)
export function pointInPolygon([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function orient(a, b, c) {
  const v = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
  return v === 0 ? 0 : v > 0 ? 1 : 2;
}
function onSegment(a, b, c) {
  return b[0] <= Math.max(a[0], c[0]) && b[0] >= Math.min(a[0], c[0]) && b[1] <= Math.max(a[1], c[1]) && b[1] >= Math.min(a[1], c[1]);
}
function segmentsIntersect(p1, p2, p3, p4) {
  const o1 = orient(p1, p2, p3), o2 = orient(p1, p2, p4), o3 = orient(p3, p4, p1), o4 = orient(p3, p4, p2);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && onSegment(p1, p3, p2)) || (o2 === 0 && onSegment(p1, p4, p2)) ||
         (o3 === 0 && onSegment(p3, p1, p4)) || (o4 === 0 && onSegment(p3, p2, p4));
}

// Does a line [[lon, lat], ...] touch or cross a polygon ring?
// (flat lon/lat maths: fine for zones a few hundred miles across)
export function lineCrossesPolygon(line, ring) {
  if (line.some((p) => pointInPolygon(p, ring))) return true;
  for (let i = 0; i < line.length - 1; i++) {
    for (let j = 0, k = ring.length - 1; j < ring.length; k = j++) {
      if (segmentsIntersect(line[i], line[i + 1], ring[k], ring[j])) return true;
    }
  }
  return false;
}