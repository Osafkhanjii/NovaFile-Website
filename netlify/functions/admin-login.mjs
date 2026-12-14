/* POST /api/admin/login {password} -> {token}
 * Only the owner's password opens the admin dashboard (checked against a
 * scrypt hash, see checkAdminPassword). Wrong attempts are slowed down. */
import { json, readBody, sign, checkAdminPassword } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = await readBody(req);
  const given = b && typeof b.password === "string" ? b.password : "";
  if (!checkAdminPassword(given)) {
    await new Promise((r) => setTimeout(r, 2000));
    return json({ error: "Wrong password." }, 401);
  }
  return json({ token: await sign({ role: "admin" }, 60 * 60 * 12) });
};

export const config = { path: "/api/admin/login" };
