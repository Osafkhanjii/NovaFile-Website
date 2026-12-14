/* GET    /api/comments              -> public list, newest first. With a Bearer token
 *                                      the caller's own comments carry mine: true.
 * POST   /api/comments {text}       -> new comment (signed-in Google users; many allowed)
 * PATCH  /api/comments?id=ID {text} -> edit your own comment
 * DELETE /api/comments?id=ID        -> delete your own comment
 * Emails are never returned here; only the admin dashboard shows them. */
import { store, json, readBody, cleanText, verify, bearer, eventKey, listKeys, getMany, allRatings } from "../lib/shared.mjs";

const SHOW = 200;
const ID_RE = /^\d{14}-[0-9a-f]{8}$/;

function publicView(c, stars, me) {
  return {
    id: c.id, name: c.name, text: c.text, at: c.at,
    edited: c.editedAt || null,
    stars: stars.get(c.email) || 0,
    reply: c.reply ? { text: c.reply.text, at: c.reply.at, edited: c.reply.editedAt || null } : null,
    mine: !!(me && me.email === c.email),
  };
}

export default async (req) => {
  const st = store();
  const who = await verify(bearer(req));
  const me = who && who.role === "user" ? who : null;

  if (req.method === "GET") {
    const keys = (await listKeys(st, "c/")).reverse().slice(0, SHOW);
    const [list, ratings] = await Promise.all([getMany(st, keys), allRatings(st)]);
    const stars = new Map(ratings.map((r) => [r.email, r.stars]));
    return json({ comments: list.map((c) => publicView(c, stars, me)) });
  }

  if (!me) return json({ error: "Please sign in to comment." }, 401);

  if (req.method === "POST") {
    const b = await readBody(req);
    const text = cleanText(b && b.text, 1000);
    if (text.length < 2) return json({ error: "Comment is empty." }, 400);

    const ukey = "u/" + me.email;
    const user = (await st.get(ukey, { type: "json" })) || { email: me.email, name: me.name };
    if (user.lastCommentAt && Date.now() - Date.parse(user.lastCommentAt) < 20000) {
      return json({ error: "Please wait a few seconds before posting again." }, 429);
    }
    const now = new Date().toISOString();
    const key = eventKey("c/");
    const c = { id: key.slice(2), email: me.email, name: user.name || me.name, text, at: now };
    await st.setJSON(key, c);
    user.lastCommentAt = now;
    await st.setJSON(ukey, user);
    return json({ comment: { id: c.id, name: c.name, text: c.text, at: c.at } }, 201);
  }

  if (req.method === "PATCH" || req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id") || "";
    if (!ID_RE.test(id)) return json({ error: "Bad comment id." }, 400);
    const key = "c/" + id;
    const c = await st.get(key, { type: "json" });
    if (!c) return json({ error: "This comment no longer exists." }, 404);
    if (c.email !== me.email) return json({ error: "You can only change your own comments." }, 403);

    if (req.method === "DELETE") {
      await st.delete(key);
      return json({ ok: true });
    }
    const b = await readBody(req);
    const text = cleanText(b && b.text, 1000);
    if (text.length < 2) return json({ error: "Comment is empty." }, 400);
    c.text = text;
    c.editedAt = new Date().toISOString();
    await st.setJSON(key, c);
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/comments" };
