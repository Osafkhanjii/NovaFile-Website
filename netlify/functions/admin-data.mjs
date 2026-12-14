/* Admin dashboard data (admin token required).
 * GET    /api/admin/data           -> totals, users, recent logins, downloads, comments
 * DELETE /api/admin/data?comment=ID -> remove one comment
 * DELETE /api/admin/data?rating=EMAIL -> remove one rating
 * POST   /api/admin/data?reply=ID {text} -> add or edit your reply to a comment
 * DELETE /api/admin/data?reply=ID        -> remove your reply (the comment stays) */
import { store, json, requireAdmin, listKeys, getMany, allRatings, summary, cleanEmail, cleanText, readBody } from "../lib/shared.mjs";

const RECENT = 300;

export default async (req) => {
  if (!(await requireAdmin(req))) return json({ error: "Admin sign-in required." }, 401);
  const st = store();

  // POST ?reply=<comment id> {text}: set (or, with empty text, remove) the admin reply.
  if (req.method === "POST" && new URL(req.url).searchParams.has("reply")) {
    const id = new URL(req.url).searchParams.get("reply") || "";
    if (!/^\d{14}-[0-9a-f]{8}$/.test(id)) return json({ error: "Bad comment id." }, 400);
    const c = await st.get("c/" + id, { type: "json" });
    if (!c) return json({ error: "Comment not found." }, 404);
    const b = await readBody(req);
    const text = cleanText(b && b.text, 2000);
    if (!text) return json({ error: "Reply is empty." }, 400);
    const now = new Date().toISOString();
    c.reply = c.reply ? { ...c.reply, text, editedAt: now } : { text, at: now };
    await st.setJSON("c/" + id, c);
    return json({ ok: true });
  }

  // DELETE ?reply=<comment id>: remove only the admin reply; the comment stays.
  if (req.method === "DELETE" && new URL(req.url).searchParams.has("reply")) {
    const id = new URL(req.url).searchParams.get("reply") || "";
    if (!/^\d{14}-[0-9a-f]{8}$/.test(id)) return json({ error: "Bad comment id." }, 400);
    const c = await st.get("c/" + id, { type: "json" });
    if (!c) return json({ error: "Comment not found." }, 404);
    delete c.reply;
    await st.setJSON("c/" + id, c);
    return json({ ok: true });
  }

  if (req.method === "DELETE" && new URL(req.url).searchParams.has("rating")) {
    const email = cleanEmail(new URL(req.url).searchParams.get("rating"));
    if (!email) return json({ error: "Bad rating id." }, 400);
    await st.delete("r/" + email);
    return json({ ok: true });
  }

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
