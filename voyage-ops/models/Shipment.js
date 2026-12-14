import mongoose from "mongoose";
const { Schema } = mongoose;

const ShipmentSchema = new Schema(
  {
    voyage: { type: Schema.Types.ObjectId, ref: "Voyage", required: true },
    client: { type: String, required: true },
    cargoType: String,
    quantityTons: Number,
    destination: { type: String, uppercase: true },   // Node code (port)
    deadline: { type: Date, required: true },
    bufferStockDays: { type: Number, default: 0 },    // safety stock at client
    projectedArrival: Date,
    delayHours: { type: Number, default: 0 },
    status: { type: String, enum: ["On Track", "At Risk", "Late", "Delivered"], default: "On Track" },
    suggestedFix: String,                             // e.g. "Air-freight 20% / use buffer stock"
  },
  { timestamps: true }
);

export default mongoose.models.Shipment || mongoose.model("Shipment", ShipmentSchema);