/* GET /api/admin/usage (admin token required)
 * App users for the dashboard. Separate from /api/admin/data, so a problem
 * here can never take down the rest of the dashboard.
 * Days are UTC days; "7 days" means today and the 6 days before it. */
import { store, json, requireAdmin, listKeys, getMany } from "../lib/shared.mjs";

const RECENT = 300;
const DAY = 86400000;

export default async (req) => {
  if (!(await requireAdmin(req))) return json({ error: "Admin sign-in required." }, 401);
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const st = store();
  const all = await getMany(st, await listKeys(st, "i/"));
  const since = (days) => new Date(Date.now() - (days - 1) * DAY).toISOString().slice(0, 10);
  const count = (field, days) => {
    const from = since(days);
    return all.filter((u) => String(u[field]).slice(0, 10) >= from).length;
  };

  const perVersion = {};
  all.forEach((u) => { perVersion[u.version] = (perVersion[u.version] || 0) + 1; });
  const versions = Object.entries(perVersion)
    .map(([version, users]) => ({ version, users }))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));

  all.sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
  return json({
    totals: {
      users: all.length,
      newToday: count("firstSeen", 1),
      new7: count("firstSeen", 7),
      new30: count("firstSeen", 30),
      activeToday: count("lastSeen", 1),
      active7: count("lastSeen", 7),
      active30: count("lastSeen", 30),
    },
    versions,
    users: all.slice(0, RECENT).map((u) => ({
      id: String(u.id).slice(0, 8), firstSeen: u.firstSeen, lastSeen: u.lastSeen, version: u.version, days: u.days || 1,
    })),
  });
};

export const config = { path: "/api/admin/usage" };
