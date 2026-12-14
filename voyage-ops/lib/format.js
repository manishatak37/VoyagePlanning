export const cn = (...c) => c.filter(Boolean).join(" ");

export const fmtDay = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export const usdShort = (n) => {
  if (n == null) return "—";
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
};

export const hoursSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / 3600000 : null);

export const timeAgo = (d) => {
  const h = hoursSince(d);
  if (h == null) return "—";
  const m = Math.round(h * 60);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (h < 24) return `${Math.round(h)} h ago`;
  const days = Math.round(h / 24);
  return days < 7 ? `${days} d ago` : fmtDay(d);
};

export const waitingFor = (d) => {
  const h = hoursSince(d);
  if (h == null) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} d`;
};

export const daysBetween = (a, b) => (a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 86400000 : null);