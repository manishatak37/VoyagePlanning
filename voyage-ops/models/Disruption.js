import mongoose from "mongoose";

// What was closed (for Closure disruptions)
const TargetSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["node", "edge"], required: true },
    code: String, // node code, e.g. "SUEZ_N"
    from: String, // edge start code
    to: String, // edge end code
    name: String, // e.g. "Suez Canal"
    wasClosed: { type: Boolean, default: false }, // already closed before → don't reopen on resolve
  },
  { _id: false }
);

// Voyages hit when the disruption was created
const AffectedSchema = new mongoose.Schema(
  {
    voyage: { type: mongoose.Schema.Types.ObjectId, ref: "Voyage" },
    voyageNo: String,
    status: String, // voyage status at that moment
    planner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reason: String, // e.g. "Route uses Suez Canal (closed)"
  },
  { _id: false }
);

const DisruptionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ["Storm", "Conflict", "Piracy", "Closure", "Advisory"], required: true },
    message: { type: String, default: "" },
    severity: { type: Number, min: 1, max: 10, required: true },

    area: { type: mongoose.Schema.Types.Mixed, default: null }, // GeoJSON Polygon, [lon, lat]
    targets: [TargetSchema],

    validFrom: { type: Date, default: Date.now },
    validTo: { type: Date, default: null },

    status: { type: String, enum: ["Active", "Resolved"], default: "Active" },
    resolvedAt: Date,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolveNote: String,

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    linkedZone: { type: mongoose.Schema.Types.ObjectId, ref: "RiskZone", default: null },
    affected: [AffectedSchema],
  },
  { timestamps: true }
);

DisruptionSchema.index({ status: 1, validTo: 1 });
DisruptionSchema.index({ "affected.voyage": 1 });

export default mongoose.models.Disruption || mongoose.model("Disruption", DisruptionSchema);