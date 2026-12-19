// Applies a what-if to data ALREADY LOADED in memory. Nothing is written to the database.
// scenario = { closeNodes: ["CODE"], closeLanes: [{ from, to }], zones: [{ type, severity, area, name }] }
export function applyScenario({ nodes = [], edges = [], zones = null }, scenario) {
  if (!scenario) return;

  const closeNodes = new Set((scenario.closeNodes || []).map((c) => String(c).toUpperCase()));
  for (const n of nodes) {
    if (closeNodes.has(n.code)) {
      n.status = "closed";
      n.closedReason = "What-if: closed";
    }
  }

  for (const l of scenario.closeLanes || []) {
    for (const e of edges) {
      if ((e.from === l.from && e.to === l.to) || (e.from === l.to && e.to === l.from)) {
        e.active = false;
        e.blockedReason = "What-if: closed";
      }
    }
  }

  if (zones) {
    (scenario.zones || []).forEach((z, i) =>
      zones.push({ _id: `whatif-${i}`, name: z.name || `What-if ${z.type}`, type: z.type, severity: z.severity ?? 8, area: z.area, validFrom: null, validTo: null })
    );
  }
}