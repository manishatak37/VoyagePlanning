import mongoose from "mongoose";

// Rough demo values (charter hire / running cost per day), editable per vessel
export const DAILY_COST_BY_TYPE = {
  "General Cargo": 10000,
  "Bulk Carrier": 15000,
  Tanker: 25000,
  Container: 35000,
  LNG: 60000,
};

const VesselSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    imo: { type: String, required: true, unique: true, trim: true },
    type: {
      type: String,
      enum: ["Bulk Carrier", "Tanker", "Container", "General Cargo", "LNG"],
      required: true,
    },
    dwt: { type: Number, required: true },              // capacity (tons)
    draftM: Number,                                     // must be < edge.maxDraftM
    speedKnots: { type: Number, required: true },
    fuelPerDayTons: { type: Number, required: true },
    dailyCostUsd: {
      type: Number,
      default: function () {
        return DAILY_COST_BY_TYPE[this.type] ?? 15000;
      },
    },
    maxSafeWaveM: { type: Number, default: 6 },
    status: { type: String, enum: ["Available", "On Voyage", "Maintenance"], default: "Available" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.Vessel || mongoose.model("Vessel", VesselSchema);