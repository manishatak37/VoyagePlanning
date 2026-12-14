import mongoose from "mongoose";
const { Schema } = mongoose;

const DisruptionSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["CloseNode", "CloseEdge", "CloseGroup", "Storm", "Piracy", "Congestion"],
      required: true,
    },
    targets: [String],                    // node codes, "FROM-TO" for edges, or group "SUEZ"
    zone: {                               // for Storm / Piracy areas
      type: { type: String, enum: ["Polygon"] },
      coordinates: [[[Number]]],
    },
    severity: { type: Number, min: 0, max: 10 },
    note: String,
  },
  { _id: false }
);

const ScenarioSchema = new Schema(
  {
    name: { type: String, required: true },
    voyage: { type: Schema.Types.ObjectId, ref: "Voyage" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    disruptions: [DisruptionSchema],
    result: {
      baselinePath: [String],
      newPath: [String],
      extraHours: Number,
      extraCostUsd: Number,
      riskBefore: Number,
      riskAfter: Number,
      lateShipments: [{ type: Schema.Types.ObjectId, ref: "Shipment" }],
      explanation: String,
    },
  },
  { timestamps: true }
);

export default mongoose.models.Scenario || mongoose.model("Scenario", ScenarioSchema);