import { after } from "next/server";
import User from "@/models/User";
import Alert from "@/models/Alert";
import { emailUsers } from "@/lib/email";

/*
  Planner acted → alert all Admins. Admin acted → alert the Planner. Never throws.
  email (optional): { subject, lines, linkText }  → also sends an email after the response
*/
export async function notifyOtherSide({ actor, voyage, type = "VoyageUpdate", severity = "Low", message, email }) {
  try {
    let to = [];
    const toAdmins = actor.role !== "Admin";
    if (!toAdmins) {
      if (voyage.createdBy) to = [voyage.createdBy];
    } else {
      const admins = await User.find({ role: "Admin", isActive: true }).select("_id").lean();
      to = admins.map((a) => a._id);
    }
    if (!to.length) return;

    await Alert.insertMany(to.map((id) => ({ voyage: voyage._id, type, severity, message, forUser: id })));

    if (email) {
      const path = toAdmins ? `/admin/voyages/${voyage._id}` : `/planner/voyages/${voyage._id}`;
      after(() => emailUsers(to, { subject: email.subject, lines: email.lines || [message], path, linkText: email.linkText }));
    }
  } catch (e) {
    console.error("Notify failed:", e.message);
  }
}