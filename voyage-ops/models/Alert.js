import mongoose from "mongoose";
const { Schema } = mongoose;

const AlertSchema = new Schema(
  {
    voyage: { type: Schema.Types.ObjectId, ref: "Voyage" },
    type: {
      type: String,
      enum: ["RiskSpike", "NodeClosed", "Weather", "Piracy", "Delay", "DeadlineRisk", "ApprovalRequest", "ApprovalDecision", "VoyageUpdate","Disruption"],
      required: true,
    },
    severity: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    nodeCode: String,
    message: { type: String, required: true },
    forUser: { type: Schema.Types.ObjectId, ref: "User" },
    isRead: { type: Boolean, default: false },
    resolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

AlertSchema.index({ forUser: 1, isRead: 1 });

export default mongoose.models.Alert || mongoose.model("Alert", AlertSchema);