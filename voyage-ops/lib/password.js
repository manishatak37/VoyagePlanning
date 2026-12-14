import bcrypt from "bcryptjs";

export const MIN_PASSWORD = 8;
export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const checkPassword = (plain, hash) => (hash ? bcrypt.compare(plain, hash) : false);

export function passwordProblem(p) {
  if (typeof p !== "string" || p.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters`;
  if (p.length > 100) return "Password is too long";
  return "";
}