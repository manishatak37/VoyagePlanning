import User from "@/models/User";
import Alert from "@/models/Alert";

/* Planner acted → alert all Admins. Admin acted → alert the Planner. Never throws. */
export async function notifyOtherSide({ actor, voyage, type = "VoyageUpdate", severity = "Low", message }) {
  try {
    let to = [];
    if (actor.role === "Admin") {
      if (voyage.createdBy) to = [voyage.createdBy];
    } else {
      const admins = await User.find({ role: "Admin", isActive: true }).select("_id").lean();
      to = admins.map((a) => a._id);
    }
    if (!to.length) return;
    await Alert.insertMany(to.map((id) => ({ voyage: voyage._id, type, severity, message, forUser: id })));
  } catch (e) {
    console.error("Notify failed:", e.message);
  }
}