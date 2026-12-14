This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


<!-- Flow of the simulator planning -->
Suggested final pipeline
#	Stage	Who	What happens	Output
0	Voyage Setup	Planner	Enter vessel, ports, dates, cargo, priority; system validates	Voyage created (Draft)
1	Data Ingestion	System	Pick corridor nodes, call weather/marine APIs for the voyage dates, load risk zones and closures	Fresh node data
2	Risk Assessment	System	Score each node and edge at the ship's arrival time	Risk scores
3	Route Generation	System	Run Dijkstra 3 times, giving Fastest / Safest / Cheapest	3 route options
4	Cost, ETA & Delivery Impact	System	Fuel, tolls, port cost, CO₂, ETA, deadline check	Full numbers per route
5	Route Comparison & Selection	Planner	Side-by-side table + map + LLM explanation; pick one and write the justification	Selected route
6	What-If Simulation (optional)	Planner	Close Suez / add a storm, see the impact; go back to 5 if needed	Saved scenarios
7	Review & Submit	Planner	Final checklist, then Submit for approval	Status → Submitted

For the UI: stages 1–4 are automatic. The Planner clicks "Run Analysis" once and watches a progress bar go through 1 → 2 → 3 → 4. Stages 5–7 are where the Planner actually makes decisions. That makes a good-looking demo.


<!-- UI prompt -->
Build this UI for my Voyage Ops app.

STACK
- Next.js App Router, JavaScript (no TypeScript), Tailwind CSS
- All styling with Tailwind classes in className. No inline styles, no CSS files.
- Use the theme colours from my globals.css (pasted below). Never invent new hex colours.
- "use client" only if the component needs state or events.

COLOURS
- Primary: sea-500 (buttons, links, active), hover sea-600
- Headings / sidebar / top bar: sea-900
- Hover & selected backgrounds: sea-50; light accents: sea-100
- Page background: slate-50; cards: white with border-slate-200
- Text: slate-900; muted text: slate-500; labels: slate-700
- Success, warning, danger, risk-high colours (and their -soft backgrounds) for status only

TEXT SIZES (use only these)
- text-xs (12px): badges, captions, table headers, helper and error text
- text-sm (14px): default: inputs, buttons, labels, table cells
- text-base (16px): paragraphs, page subtitles
- text-lg (18px): card titles
- text-xl (20px): section titles
- text-2xl (24px): page titles, bold, sea-900
- text-3xl (30px): KPI numbers

SHAPE & SPACING
- Inputs and buttons: rounded-md. Cards: rounded-xl, shadow-sm. Badges: rounded-full.
- Spacing on Tailwind's scale: gap-2/4/6, p-4/6. Card padding p-6.
- Focus state on inputs/buttons: ring-4 ring-sea-500/20, border-sea-500.

COMPONENT RULES
- One primary button per screen; others are secondary (white, sea-700 text, sea-200 border) or ghost.
- Buttons show a spinner and are disabled while loading.
- Inputs have a label above, helper text or error below (text-xs).
- Every form shows API errors in a danger alert box.
- Voyage status and risk always shown as coloured badges:
  Draft=slate, Optimized/Active=sea, Submitted=warning, Approved/Completed=success,
  Rejected=danger, ReplanProposed=risk-high. Risk 0-3 Low/success, 3-6 Medium/warning,
  6-8 High/risk-high, 8-10 Critical/danger.
- Handle loading, empty and error states.
- 

OUTPUT
- Give the full file(s) with the exact path for each, e.g. app/login/page.js.
- Mention any API route or other file this page depends on.

MY globals.css:
[paste your globals.css here]

WHAT I NEED:
[e.g. "Login page: email + password, calls /api/auth/login, redirects Admin to /admin and Planner to /planner"]


<!-- LifeCycle -->

PLANNER                              ADMIN
───────                              ─────
Draft ──Submit──▶ Submitted ───────▶ Approval queue
                                       │
                        ┌──── Reject (comment) ────┐
                        ▼                          ▼
                    Rejected ──fix & resubmit──▶ Submitted
                                       │
                                    Approve
                                       ▼
                                    Approved
"Start voyage" ──────────────────────▶ InTransit   (startedAt saved)
                                       │
                         ┌─────────────┴──────────────┐
                         │  ADMIN raises a disruption  │  e.g. "Suez closed",
                         │  (storm / closure / piracy) │  "Storm in Arabian Sea"
                         └─────────────┬──────────────┘
                                       ▼
            System finds the InTransit voyages whose REMAINING route is hit
                                       ▼
Planner gets alert: "VOY-0007 affected · Replan required"
"Replan" ─▶ stepper starts from the ship's next point
         ─▶ Submit replan ────────────▶ Admin reviews the change
                                         Approve → new route becomes active
                                         Reject  → keep the current route (comment)
"Mark completed" ────────────────────▶ Completed

