import nodemailer from "nodemailer";
import User from "@/models/User";

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });
  }
  return transporter;
}

// Make user text safe inside HTML
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/* Simple branded email */
function layout({ name, lines = [], path, linkText = "Open in Voyage Ops" }) {
  const body = lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join("");
  const button = path
    ? `<p style="margin:20px 0"><a href="${appUrl()}${path}" style="background:#1d6fa5;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">${esc(linkText)}</a></p>`
    : "";
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#0f172a;max-width:560px">
    <p style="margin:0 0 16px;font-weight:700;color:#0c4a6e">Voyage Ops</p>
    <p style="margin:0 0 12px">Hi ${esc(name || "there")},</p>
    ${body}
    ${button}
    <p style="margin:24px 0 0;font-size:12px;color:#64748b">You're receiving this because you use Voyage Ops.</p>
  </div>`;
}

/* Send one email. Returns true/false, never throws. */
export async function sendEmail({ to, subject, html, text }) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.warn("Email not sent: GMAIL_USER / GMAIL_APP_PASSWORD missing in .env.local");
    return false;
  }
  try {
    await getTransporter().sendMail({
      from: `"Voyage Ops" <${process.env.GMAIL_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return true;
  } catch (e) {
    console.error("Email error:", e.message);
    return false;
  }
}

/* Email a list of users (by id). Each user gets their own email. Never throws. */
export async function emailUsers(userIds = [], { subject, lines = [], path, linkText }) {
  try {
    const ids = [...new Set(userIds.filter(Boolean).map(String))];
    if (!ids.length) return;
    const users = await User.find({ _id: { $in: ids }, isActive: { $ne: false } }).select("name email").lean();
    await Promise.allSettled(
      users
        .filter((u) => u.email)
        .map((u) =>
          sendEmail({
            to: u.email,
            subject,
            html: layout({ name: u.name, lines, path, linkText }),
            text: [...lines, path ? `${appUrl()}${path}` : ""].filter(Boolean).join("\n\n"),
          })
        )
    );
  } catch (e) {
    console.error("emailUsers failed:", e.message);
  }
}