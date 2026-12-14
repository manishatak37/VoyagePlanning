import mongoose from "mongoose";

const ForecastSchema = new mongoose.Schema(
  {
    time: Date,
    waveHeightM: Number,
    windSpeedKn: Number,
    weatherRisk: Number, // 0-10 (filled in step 3)
    source: { type: String, enum: ["forecast", "seasonal", "mixed"], default: "forecast" },
  },
  { _id: false }
);

const NodeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // "SUEZ_N"
    name: { type: String, required: true },
    type: { type: String, enum: ["port", "waypoint", "chokepoint"], required: true },
    group: String,                                      // "SUEZ": links canal/strait ends
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true },  // [longitude, latitude]
    },
    region: String,

    status: { type: String, enum: ["open", "closed"], default: "open" },
    closedReason: String,

    port: {
      unlocode: String,
      country: String,
      portCostUsd: Number,
      avgWaitHours: Number,
    },

    staticRisk: {
      piracy: { type: Number, default: 0 },
      geopolitical: { type: Number, default: 0 },
    },

    risk: {
      weather: { type: Number, default: 0 },
      piracy: { type: Number, default: 0 },
      traffic: { type: Number, default: 0 },
      delay: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      fetchedAt: Date,
    },

    forecast: [ForecastSchema],
  },
  { timestamps: true }
);

NodeSchema.index({ location: "2dsphere" });

export default mongoose.models.Node || mongoose.model("Node", NodeSchema);