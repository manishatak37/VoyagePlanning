"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  TbHome,
  TbRoute,
  TbShip,
  TbMap,
  TbBell,
  TbPlus,
  TbArrowRight,
  TbFileText,
  TbClock,
  TbAlertTriangle,
  TbCheck,
  TbLock,
  TbBulb,
  TbRefresh,
  TbMenu2,
  TbX,
  TbLogout,
  TbShieldCheck,
  TbBolt,
  TbCurrencyDollar,
  TbDatabase,
  TbGauge,
  TbSend,
  TbClipboardList,
  TbSparkles,
  TbEye,
  TbUsers,
} from "react-icons/tb";

const cn = (...c) => c.filter(Boolean).join(" ");

/* ---------- Icons (shared: other pages import { Icon } from here) ---------- */
const ICONS = {
  home: TbHome,
  route: TbRoute,
  ship: TbShip,
  map: TbMap,
  bell: TbBell,
  plus: TbPlus,
  arrowRight: TbArrowRight,
  file: TbFileText,
  clock: TbClock,
  alert: TbAlertTriangle,
  check: TbCheck,
  lock: TbLock,
  bulb: TbBulb,
  refresh: TbRefresh,
  menu: TbMenu2,
  x: TbX,
  logout: TbLogout,
  shield: TbShieldCheck,
  zap: TbBolt,
  dollar: TbCurrencyDollar,
  database: TbDatabase,
  gauge: TbGauge,
  send: TbSend,
  clipboard: TbClipboardList,
  sparkle: TbSparkles,
  eye: TbEye,
  users: TbUsers,
};

export function Icon({ name, className = "h-5 w-5" }) {
  const Cmp = ICONS[name];
  if (!Cmp) return null;
  return <Cmp className={className} aria-hidden="true" />;
}

/* ---------- Helpers ---------- */
// Picks the most specific matching tab (so /planner/voyages/new doesn't also light up My Voyages)
function findActiveHref(tabs, pathname) {
  let best = null;
  for (const t of tabs) {
    const match = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(t.href + "/");
    if (match && (!best || t.href.length > best.length)) best = t.href;
  }
  return best;
}

/* ---------- TopBar (inner: reads the URL) ---------- */
function TopBarInner({ tabs = [], roleLabel = "", homeHref = "/" }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const activeHref = findActiveHref(tabs, pathname);
  const hasAlertsTab = tabs.some((t) => t.badge === "alerts");
  const profileHref = `${homeHref}/profile`;

  // Logged-in user
  useEffect(() => {
    let ignore = false;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json().catch(() => null);
        if (!ignore && data?.user) setUser(data.user);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [router]);

  // Unread alerts badge (refreshes every 60s, on page change, and when the Alerts page marks all read)
  const loadUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/alerts?countOnly=true");
      if (!res.ok) return;
      const data = await res.json();
      setUnread(data.unreadCount || 0);
    } catch {}
  }, []);

  useEffect(() => {
    if (!hasAlertsTab) return;
    loadUnread();
    const id = setInterval(loadUnread, 60000);
    window.addEventListener("alerts:read", loadUnread);
    return () => {
      clearInterval(id);
      window.removeEventListener("alerts:read", loadUnread);
    };
  }, [hasAlertsTab, loadUnread, pathname]);

  // Close mobile menu when navigating
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    router.replace("/login");
    router.refresh();
  };

  const initial = user?.name?.trim()?.[0]?.toUpperCase() || "";
  const badgeText = unread > 99 ? "99+" : unread;

  const TabLink = ({ tab, mobile = false }) => {
    const active = tab.href === activeHref;
    return (
      <Link
        href={tab.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/40",
          active ? "bg-white/10 text-white" : "text-sea-200 hover:bg-white/5 hover:text-white",
          mobile && "w-full"
        )}
      >
        <Icon name={tab.icon} className="h-4 w-4" />
        <span>{tab.label}</span>
        {tab.badge === "alerts" && unread > 0 && (
          <span
            className={cn(
              "min-w-[20px] rounded-full bg-danger px-1.5 py-0.5 text-center text-xs font-semibold leading-none text-white",
              mobile && "ml-auto"
            )}
          >
            {badgeText}
          </span>
        )}
      </Link>
    );
  };

  const Spinner = () => <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;

  return (
    <header className="sticky top-0 z-40 bg-sea-900 text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        {/* Logo */}
        <Link href={homeHref} className="flex shrink-0 items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-sea-500">
            <TbShip className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold">Voyage Ops</span>
        </Link>

        {/* Desktop tabs */}
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="Main">
          {tabs.map((t) => (
            <TabLink key={t.href} tab={t} />
          ))}
        </nav>

        {/* Right side */}
        <div className="ml-auto flex items-center gap-3">
          {/* Avatar + name → profile */}
          <Link href={profileHref} title="My profile" className="hidden items-center gap-2 rounded-md px-2 py-1 transition-colors hover:bg-white/10 sm:flex">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-sea-500 text-sm font-semibold">{initial}</span>
            <span className="leading-tight">
              {user ? <span className="block text-sm font-medium text-white">{user.name}</span> : <span className="block h-3.5 w-20 animate-pulse rounded bg-white/10" />}
              <span className="block text-xs text-sea-300">{roleLabel}</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="hidden cursor-pointer items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/40 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
          >
            {loggingOut ? <Spinner /> : <TbLogout className="h-4 w-4" aria-hidden="true" />}
            Logout
          </button>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="relative grid h-9 w-9 cursor-pointer place-items-center rounded-md text-sea-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sea-500/40 lg:hidden"
          >
            {menuOpen ? <TbX className="h-5 w-5" aria-hidden="true" /> : <TbMenu2 className="h-5 w-5" aria-hidden="true" />}
            {!menuOpen && unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="border-t border-white/10 px-4 pb-4 pt-2 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {tabs.map((t) => (
              <TabLink key={t.href} tab={t} mobile />
            ))}
          </nav>

          <div className="mt-3 flex items-center justify-between gap-4 border-t border-white/10 pt-3 sm:hidden">
            <Link href={profileHref} className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sea-500 text-sm font-semibold">{initial}</span>
              <span className="leading-tight">
                <span className="block text-sm font-medium">{user?.name || ""}</span>
                <span className="block text-xs text-sea-300">{roleLabel} · My profile</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-60"
            >
              {loggingOut ? <Spinner /> : <TbLogout className="h-4 w-4" aria-hidden="true" />}
              Logout
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

/* ---------- TopBar (exported): wrapped in Suspense so pages can prerender ---------- */
export default function TopBar(props) {
  return (
    <Suspense fallback={<div className="sticky top-0 z-40 h-16 bg-sea-900 shadow-sm" />}>
      <TopBarInner {...props} />
    </Suspense>
  );
}