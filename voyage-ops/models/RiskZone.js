import mongoose from "mongoose";

const RiskZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: {
      type: String,
      enum: ["Piracy", "Conflict", "Storm", "Congestion", "Restricted"],
      required: true,
    },
    severity: { type: Number, min: 0, max: 10, required: true },
    area: {
      type: { type: String, enum: ["Polygon"], default: "Polygon" },
      coordinates: { type: [[[Number]]], required: true }, // closed ring of [lon, lat]
    },
    active: { type: Boolean, default: true },
    validFrom: Date,
    validTo: Date,
    source: { type: String, enum: ["Manual", "API", "Scenario"], default: "Manual" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

RiskZoneSchema.index({ area: "2dsphere" });

export default mongoose.models.RiskZone || mongoose.model("RiskZone", RiskZoneSchema);