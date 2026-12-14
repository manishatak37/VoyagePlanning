// Pure cost formulas (no database).
// Rebuilds the exact breakdown from a route's saved `inputsUsed`, so it works
// for step 4/5 AND later for "show breakdown" / the chatbot on a saved voyage.

export const CO2_PER_TON_FUEL = 3.114; // IMO factor for heavy fuel oil (t CO₂ per t fuel)
export const DEFAULT_DAILY_COST_USD = 15000;
const DAY_MS = 24 * 3600 * 1000;

const plain = (m) => (m instanceof Map ? Object.fromEntries(m) : m || {});
const r0 = (v) => Math.round(v);
const r1 = (v) => Math.round(v * 10) / 10;

export function breakdown(inp = {}) {
  const sailingHours = inp.sailingHours || 0;
  const waitHours = inp.waitHours || 0; // canal queues
  const destWaitHours = inp.portWaitHours?.destination || 0;

  const sailingDays = sailingHours / 24;
  const timeDays = (sailingHours + waitHours + destWaitHours) / 24; // vessel is paid for every day until berth

  const fuelTons = sailingDays * (inp.fuelPerDayTons || 0);
  const fuelUsd = fuelTons * (inp.fuelPriceUsdPerTon || 0);
  const timeUsd = timeDays * (inp.dailyCostUsd ?? DEFAULT_DAILY_COST_USD);

  const tollItems = plain(inp.tollsUsd);
  const tollsUsd = Object.values(tollItems).reduce((s, v) => s + (v || 0), 0);
  const portsUsd = (inp.portCostsUsd?.origin || 0) + (inp.portCostsUsd?.destination || 0);

  const totalUsd = fuelUsd + timeUsd + tollsUsd + portsUsd;
  const co2Tons = fuelTons * (inp.co2PerTonFuel ?? CO2_PER_TON_FUEL);

  return {
    fuelTons: r0(fuelTons),
    fuelUsd: r0(fuelUsd),
    timeUsd: r0(timeUsd),
    tollsUsd: r0(tollsUsd),
    tollItems,
    portsUsd: r0(portsUsd),
    totalUsd: r0(totalUsd),
    co2Tons: r0(co2Tons),
    sailingDays: r1(sailingDays),
    timeDays: r1(timeDays),
  };
}

/** Positive = days early, negative = days late */
export function deadlineGap(berthEta, deadline) {
  if (!deadline) return null;
  const days = (new Date(deadline).getTime() - new Date(berthEta).getTime()) / DAY_MS;
  return { days: r1(days), onTime: days >= 0 };
}

export function costPerTon(totalUsd, quantityTons) {
  return quantityTons > 0 ? Math.round((totalUsd / quantityTons) * 100) / 100 : null;
}