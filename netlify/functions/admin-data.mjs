/* Admin dashboard data (admin token required).
 * GET    /api/admin/data           -> totals, users, recent logins, downloads, comments
 * DELETE /api/admin/data?comment=ID -> remove one comment */
import { store, json, requireAdmin, listKeys, getMany, allRatings, summary } from "../lib/shared.mjs";

const RECENT = 300;

export default async (req) => {
  if (!(await requireAdmin(req))) return json({ error: "Admin sign-in required." }, 401);
  const st = store();

  if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("comment") || "";
    if (!/^\d{14}-[0-9a-f]{8}$/.test(id)) return json({ error: "Bad comment id." }, 400);
    await st.delete("c/" + id);
    return json({ ok: true });
  }
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const [uKeys, lKeys, dKeys, cKeys] = await Promise.all(
    ["u/", "l/", "d/", "c/"].map((p) => listKeys(st, p))
  );
  const [users, logins, downloads, comments] = await Promise.all([
    getMany(st, uKeys),
    getMany(st, lKeys.reverse().slice(0, RECENT)),
    getMany(st, dKeys.slice().reverse().slice(0, RECENT)),
    getMany(st, cKeys.reverse()),
  ]);

  const ratings = (await allRatings(st)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const rs = summary(ratings);
  const signedInDownloads = users.reduce((n, u) => n + (u.downloads || 0), 0);
  users.sort((a, b) => String(b.lastLogin).localeCompare(String(a.lastLogin)));

  return json({
    totals: {
      downloads: dKeys.length,
      signedInDownloads,
      anonymousDownloads: Math.max(0, dKeys.length - signedInDownloads),
      users: uKeys.length,
      logins: lKeys.length,
      comments: cKeys.length,
      ratings: rs.count,
      averageRating: rs.average,
    },
    users, logins, downloads, comments, ratings,
  });
};

export const config = { path: "/api/admin/data" };
