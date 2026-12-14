// Open-Meteo client (free, no API key).
// - Real forecast for hours inside the forecast range
// - "Seasonal" estimate (same dates last year) for hours beyond it
import { addHours, addYears, floorToHours, isoDate, isoHour, maxDate, minDate, startOfUTCDay } from "@/lib/geo";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const MARINE_URL = "https://marine-api.open-meteo.com/v1/marine";
const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";

export const STEP_HOURS = 3;          // store one value every 3 hours
export const WIND_FORECAST_DAYS = 16; // Open-Meteo forecast range
export const WAVE_FORECAST_DAYS = 8;  // marine forecast range (lower this if you see wave forecast errors)
const BATCH_SIZE = 50;                // coordinates per request
const TIMEOUT_MS = 12000;

const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

/** One request for many coordinates. Returns [Map(isoHour → value)] per coordinate, or null if no range. */
async function fetchSeries(url, coords, start, end, variable, extra = {}) {
  if (start > end) return null;
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat.toFixed(3)).join(","),
    longitude: coords.map((c) => c.lng.toFixed(3)).join(","),
    hourly: variable,
    timezone: "GMT",
    start_date: isoDate(start),
    end_date: isoDate(end),
    ...extra,
  });

  const res = await fetch(`${url}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.reason || `HTTP ${res.status}`);

  const list = Array.isArray(body) ? body : [body]; // single location returns an object
  return list.map((loc) => {
    const m = new Map();
    const times = loc?.hourly?.time || [];
    const vals = loc?.hourly?.[variable] || [];
    times.forEach((t, i) => {
      if (vals[i] != null) m.set(t, vals[i]);
    });
    return m;
  });
}

function buildTimeline(start, end, windFc, waveFc, windLy, waveLy) {
  const out = [];
  for (let t = floorToHours(start, STEP_HOURS); t <= end; t = addHours(t, STEP_HOURS)) {
    const key = isoHour(t);
    const lyKey = isoHour(addYears(t, -1));

    let wind = windFc?.get(key) ?? null;
    let windSrc = wind != null ? "forecast" : null;
    if (wind == null && windLy?.has(lyKey)) {
      wind = windLy.get(lyKey);
      windSrc = "seasonal";
    }

    let wave = waveFc?.get(key) ?? null; // null on land / ports
    let waveSrc = wave != null ? "forecast" : null;
    if (wave == null && waveLy?.has(lyKey)) {
      wave = waveLy.get(lyKey);
      waveSrc = "seasonal";
    }

    if (wind == null && wave == null) continue;

    const srcs = [windSrc, waveSrc].filter(Boolean);
    const source = srcs.every((s) => s === "forecast") ? "forecast" : srcs.every((s) => s === "seasonal") ? "seasonal" : "mixed";

    out.push({ time: t, windSpeedKn: round1(wind), waveHeightM: round1(wave), source });
  }
  return out;
}

/**
 * coords: [{ lat, lng }]
 * Returns { timelines: [[{ time, windSpeedKn, waveHeightM, source }]], errors: [string], seasonalWaveMissing }
 */
export async function fetchWeather(coords, windowStart, windowEnd) {
  const today = startOfUTCDay(new Date());
  const windFcEnd = minDate(windowEnd, addHours(today, WIND_FORECAST_DAYS * 24 - 1));
  const waveFcEnd = minDate(windowEnd, addHours(today, WAVE_FORECAST_DAYS * 24 - 1));

  // Anything after the shorter forecast range may need a seasonal estimate
  const seasonalFrom = maxDate(windowStart, minDate(windFcEnd, waveFcEnd));
  const needSeasonal = windowEnd > seasonalFrom;
  const lyStart = addYears(seasonalFrom, -1);
  const lyEnd = addYears(windowEnd, -1);

  const timelines = [];
  const errors = [];
  let seasonalWaveMissing = false;

  for (let b = 0; b < coords.length; b += BATCH_SIZE) {
    const batch = coords.slice(b, b + BATCH_SIZE);

    const [windFc, waveFc, windLy, waveLy] = await Promise.allSettled([
      fetchSeries(FORECAST_URL, batch, windowStart, windFcEnd, "wind_speed_10m", { wind_speed_unit: "kn" }),
      fetchSeries(MARINE_URL, batch, windowStart, waveFcEnd, "wave_height"),
      needSeasonal ? fetchSeries(ARCHIVE_URL, batch, lyStart, lyEnd, "wind_speed_10m", { wind_speed_unit: "kn" }) : null,
      needSeasonal ? fetchSeries(MARINE_URL, batch, lyStart, lyEnd, "wave_height") : null,
    ]);

    if (windFc.status === "rejected") errors.push(`Wind forecast: ${windFc.reason?.message}`);
    if (waveFc.status === "rejected") errors.push(`Wave forecast: ${waveFc.reason?.message}`);
    if (windLy.status === "rejected") errors.push(`Seasonal wind: ${windLy.reason?.message}`);
    if (waveLy.status === "rejected") seasonalWaveMissing = true;

    const val = (r) => (r.status === "fulfilled" ? r.value : null);
    const wf = val(windFc);
    const vf = val(waveFc);
    const wl = val(windLy);
    const vl = val(waveLy);

    batch.forEach((_, i) => timelines.push(buildTimeline(windowStart, windowEnd, wf?.[i], vf?.[i], wl?.[i], vl?.[i])));
  }

  return { timelines, errors, seasonalWaveMissing };
}

// Weather entry closest to a time (within one step), or null
export function weatherAt(forecast = [], time) {
  if (!forecast?.length || !time) return null;
  const t = new Date(time).getTime();
  let best = null;
  let bestDiff = Infinity;
  for (const f of forecast) {
    const diff = Math.abs(new Date(f.time).getTime() - t);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f;
    }
  }
  if (!best || bestDiff > STEP_HOURS * 3600 * 1000) return null;
  return {
    time: best.time,
    waveHeightM: best.waveHeightM ?? null,
    windSpeedKn: best.windSpeedKn ?? null,
    source: best.source || "forecast",
  };
}