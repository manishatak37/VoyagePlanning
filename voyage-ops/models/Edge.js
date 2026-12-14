import mongoose from "mongoose";

const EdgeSchema = new mongoose.Schema(
  {
    from: { type: String, required: true, uppercase: true },
    to: { type: String, required: true, uppercase: true },
    type: { type: String, enum: ["sea", "canal", "strait"], default: "sea" },
    name: String,
    distanceNm: { type: Number, required: true },
    transitHours: Number,
    avgQueueHours: { type: Number, default: 0 },
    tollUsd: { type: Number, default: 0 },
    maxDraftM: Number,
    geometry: {
      type: { type: String, enum: ["LineString"] },
      coordinates: [[Number]],                          // [[lon, lat], ...]
    },
    bidirectional: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
    blockedReason: String,
  },
  { timestamps: true }
);

EdgeSchema.index({ from: 1, to: 1 }, { unique: true });

export default mongoose.models.Edge || mongoose.model("Edge", EdgeSchema);