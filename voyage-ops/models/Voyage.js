import mongoose from "mongoose";
const { Schema } = mongoose;
import { REASON_OPTIONS, MITIGATION_OPTIONS } from "@/lib/pipeline/tradeoffs";

export const VOYAGE_STATUS = [
  "Draft", "Optimized", "Submitted", "Approved", "Rejected",
  "Active", "ReplanProposed", "Completed", "Cancelled",
];

export const ROUTE_LABELS = ["Fastest", "Safest", "Cheapest"];

// A risky spot on a route, saved as it was at planning time (weather changes later)
const PointToWatchSchema = new Schema(
  {
    kind: { type: String, enum: ["node", "lane"], required: true },
    ref: String,                 // node code, or "FROM|TO" for a lane
    name: String,
    status: { type: String, enum: ["nogo", "avoid", "caution"] },
    eta: Date,                   // when THIS route reaches it
    reasons: [String],           // "Inside Gulf of Aden HRA (piracy)"
    weather: {
      waveHeightM: Number,
      windSpeedKn: Number,
      source: { type: String, enum: ["forecast", "seasonal", "mixed"] },
    },
  },
  { _id: false }
);

// Everything needed to recalculate the cost breakdown EXACTLY later
// (even if tolls or vessel data are edited afterwards)
const InputsUsedSchema = new Schema(
  {
    speedKnots: Number,
    fuelPerDayTons: Number,
    fuelPriceUsdPerTon: Number,
    dailyCostUsd: Number,
    tollsUsd: { type: Map, of: Number },        // { "Suez Canal": 400000 }
    portCostsUsd: { origin: Number, destination: Number },
    portWaitHours: { origin: Number, destination: Number },
    sailingHours: Number,                        // moving time
    waitHours: Number,                           // canal queues
    co2PerTonFuel: Number,                       // 3.114 (IMO factor, heavy fuel oil)
  },
  { _id: false }
);

// One route option (Fastest / Safest / Cheapest, merged if identical)
const RouteOptionSchema = new Schema({
  labels: [{ type: String, enum: ROUTE_LABELS }],
  recommended: { type: Boolean, default: false },
  fallback: { type: Boolean, default: false }, // "least-risk": no fully safe route existed
  path: [{ type: String, uppercase: true }],   // node codes in order
  distanceNm: Number,
  durationHours: Number,
  eta: Date,                                   // end of sea passage
  berthEta: Date,                              // eta + destination port waiting
  totalCostUsd: Number,
  co2Tons: Number,
  canalsUsed: [String],
  zonesCrossed: [String],
  flags: {
    avoid: { type: Number, default: 0 },
    caution: { type: Number, default: 0 },
    clear: { type: Number, default: 0 },
  },
  meetsDeadline: { type: Boolean, default: null },
  pointsToWatch: [PointToWatchSchema],
  inputsUsed: InputsUsedSchema,
  explanation: String,                         // LLM text, later
  computedAt: { type: Date, default: Date.now },
});

const StatusHistorySchema = new Schema(
  {
    from: String,
    to: String,
    by: { type: Schema.Types.ObjectId, ref: "User" },
    role: String,
    comment: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ReplanSchema = new mongoose.Schema({
  round: Number,
  status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
  shipAt: { code: String, name: String }, // where the ship is
  from: { code: String, name: String }, // where the new route starts
  startAt: Date, // time the new route starts at "from"
  reason: String,
  disruptions: [String], // titles of linked disruptions
  selected: { type: mongoose.Schema.Types.Mixed }, // the chosen new route (from "from" to destination)
  oldBerthEta: Date,
  oldCostUsd: Number,
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  requestedAt: Date,
  review: {
    outcome: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at: Date,
    comment: String,
  },
});

// Planner's decision (current one, editable while Draft / Rejected)
const RiskAcceptedSchema = new Schema(
  {
    ref: String,                  // matches routeOption.pointsToWatch.ref
    name: String,
    status: { type: String, enum: ["nogo", "avoid", "caution"] },
    mitigations: [{ type: String, enum: MITIGATION_OPTIONS.map((o) => o.value) }],
    note: String,
  },
  { _id: false }
);

const AlternativeRejectedSchema = new Schema(
  {
    routeKey: String,             // path joined with ">" (stable between saves)
    labels: [String],
    reason: String,
  },
  { _id: false }
);

const DecisionSchema = new Schema(
  {
    summary: { type: String, default: "" },
    reasons: [{ type: String, enum: REASON_OPTIONS.map((o) => o.value) }],
    details: { type: String, default: "" },
    risksAccepted: [RiskAcceptedSchema],
    alternativesRejected: [AlternativeRejectedSchema],
    deadline: {
      customerInformed: { type: String, enum: ["Yes", "No", "NA", ""], default: "" },
      note: { type: String, default: "" },
    },
    assumptions: { type: String, default: "" },
    updatedAt: Date,
  },
  { _id: false }
);

// Frozen copy saved at EVERY Submit (step 8) + the Admin's review
const SubmissionSchema = new Schema(
  {
    round: Number,
    submittedAt: Date,
    submittedBy: { type: Schema.Types.ObjectId, ref: "User" },
    selectedRouteId: Schema.Types.ObjectId,
    routeSnapshot: {
      labels: [String],
      path: [String],
      totalCostUsd: Number,
      durationHours: Number,
      berthEta: Date,
      co2Tons: Number,
    },
    decision: DecisionSchema,
    review: {
      outcome: { type: String, enum: ["Approved", "Rejected"] },
      by: { type: Schema.Types.ObjectId, ref: "User" },
      at: Date,
      comment: String,
    },
  },
  { _id: false }
);

const ScheduleStopSchema = new mongoose.Schema(
  {
    node: String, // node id or code
    name: String,
    kind: String, // port / waypoint / chokepoint
    lat: Number,
    lng: Number,
    eta: Date,
    flag: { type: String, default: null }, // nogo / avoid / caution
  },
  { _id: false }
);

const ActiveRouteSchema = new mongoose.Schema(
  {
    sourceRouteId: { type: mongoose.Schema.Types.ObjectId },
    labels: [String],
    path: [String],
    canalsUsed: [String],
    distanceNm: Number,
    durationHours: Number,
    totalCostUsd: Number,
    co2Tons: Number,
    departedAt: Date,
    arrivalEta: Date,
    berthEta: Date,
    schedule: [ScheduleStopSchema],
    version: { type: Number, default: 1 },
    setAt: Date,
    setBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reason: String,
  },
  { _id: false }
);



const VoyageSchema = new Schema(
  {
    voyageNo: { type: String, required: true, unique: true }, // "VOY-2026-0001"
    title: String,

    // Setup (step 1)
    vessel: { type: Schema.Types.ObjectId, ref: "Vessel", required: true },
    origin: { type: String, required: true, uppercase: true },
    destination: { type: String, required: true, uppercase: true },
    departureDate: { type: Date, required: true },
    deadline: Date,
    cargo: {
      type: { type: String },
      quantityTons: Number,
    },
    fuelPriceUsdPerTon: { type: Number, default: 600 },
    priority: { type: String, enum: ["Time", "Cost", "Safety", "Balanced"], default: "Balanced" },

    // Routes (steps 4-5) and choice (step 6)
    routeOptions: [RouteOptionSchema],
    selectedRouteId: Schema.Types.ObjectId,
    decision: { type: DecisionSchema, default: () => ({}) },
    submissions: [SubmissionSchema],

    // Workflow
    status: { type: String, enum: VOYAGE_STATUS, default: "Draft" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    submittedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    adminComment: String,
    statusHistory: [StatusHistorySchema],

    // Live voyage
    currentNode: String,
    actual: {
      departedAt: Date,
      arrivedAt: Date,
      fuelTons: Number,
      totalCostUsd: Number,
    },
    replanProposals: [ReplanSchema],

    // Revisions
    version: { type: Number, default: 1 },
    parentVoyage: { type: Schema.Types.ObjectId, ref: "Voyage" },
    activeRoute: { type: ActiveRouteSchema, default: null },
    replans: [ReplanSchema],
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    arrival: {
      plannedBerthEta: Date,
      actualAt: Date,
      delayHours: Number,
      plannedDays: Number,
      actualDays: Number,
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

VoyageSchema.index({ status: 1, createdBy: 1 });

VoyageSchema.virtual("selectedRoute").get(function () {
  if (!this.selectedRouteId || !this.routeOptions) return null;
  return this.routeOptions.find((r) => r._id.equals(this.selectedRouteId)) || null;
});



export default mongoose.models.Voyage || mongoose.model("Voyage", VoyageSchema);