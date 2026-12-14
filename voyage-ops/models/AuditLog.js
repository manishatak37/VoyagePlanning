import mongoose from "mongoose";
const { Schema } = mongoose;

const AuditLogSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    role: String,
    action: { type: String, required: true },   // "VOYAGE_SUBMITTED", "EDGE_CLOSED"
    entityType: String,                          // "Voyage", "Node", "Edge", "User"
    entityId: Schema.Types.ObjectId,
    details: Schema.Types.Mixed,
  },
  { timestamps: true }
);

AuditLogSchema.index({ entityType: 1, entityId: 1 });

export default mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);