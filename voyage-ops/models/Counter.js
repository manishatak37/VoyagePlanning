import mongoose from "mongoose";

// One document per counter, e.g. { _id: "voyage-2026", seq: 7 }
const CounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export default mongoose.models.Counter || mongoose.model("Counter", CounterSchema);