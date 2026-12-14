/* POST /api/admin/login {password} -> {token}
 * The password is the ADMIN_PASSWORD environment variable; nobody else
 * can obtain an admin token. Wrong attempts are slowed down. */
import { json, readBody, sign, safeEqual } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass || pass.length < 8) return json({ error: "Admin password is not configured on the server." }, 503);
  const b = await readBody(req);
  const given = b && typeof b.password === "string" ? b.password : "";
  if (!given || !safeEqual(given, pass)) {
    await new Promise((r) => setTimeout(r, 1500));
    return json({ error: "Wrong password." }, 401);
  }
  return json({ token: await sign({ role: "admin" }, 60 * 60 * 12) });
};

export const config = { path: "/api/admin/login" };
