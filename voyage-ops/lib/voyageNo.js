import { connectDB } from "@/lib/db";
import Counter from "@/models/Counter";

// Atomic: even if many drafts are saved at the same instant, each gets a different number.
// Resets every year: VOY-2027-0001.
export async function nextVoyageNo(date = new Date()) {
  await connectDB();
  const year = date.getUTCFullYear();
  const c = await Counter.findOneAndUpdate(
    { _id: `voyage-${year}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();
  return `VOY-${year}-${String(c.seq).padStart(4, "0")}`;
}