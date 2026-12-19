// Tab lists for the reusable TopBar.
// exact: true  → only active on that exact URL
// badge: "alerts" → shows the unread alert count
export const plannerTabs = [
  { label: "Dashboard", href: "/planner", icon: "home", exact: true },
  { label: "Plan Route", href: "/planner/voyages/new", icon: "route" },
  { label: "My Voyages", href: "/planner/voyages", icon: "ship" },
    { label: "Simulator", href: "/planner/simulator", icon: "sparkle" },
  // { label: "Live Monitoring", href: "/planner/monitoring", icon: "map" },
  { label: "Alerts", href: "/planner/alerts", icon: "bell", badge: "alerts" },
];

// For later: same TopBar, different tabs
export const adminTabs = [
  { label: "Dashboard", href: "/admin", icon: "home", exact: true },
  { label: "Approvals", href: "/admin/approvals", icon: "check" },
  { label: "Disruptions", href: "/admin/disruptions", icon: "alert" },
  { label: "Users", href: "/admin/users", icon: "users" },
  { label: "Simulator", href: "/planner/simulator", icon: "sparkle" },
  // { label: "Voyages", href: "/admin/voyages", icon: "ship" },
  { label: "Master Data", href: "/admin/master-data", icon: "database" },
  { label: "Alerts", href: "/admin/alerts", icon: "bell", badge: "alerts" },
];