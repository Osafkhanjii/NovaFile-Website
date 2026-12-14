/* GET  /api/comments          -> public list {comments:[{id,name,text,at}]}, newest first
 * POST /api/comments {text}   -> signed-in visitors only (Bearer token)
 * Emails are never returned here; only the admin dashboard shows them. */
import { store, json, readBody, cleanText, verify, bearer, eventKey, listKeys, getMany, allRatings } from "../lib/shared.mjs";

const SHOW = 200;

export default async (req) => {
  const st = store();

  if (req.method === "GET") {
    const keys = (await listKeys(st, "c/")).reverse().slice(0, SHOW);
    const [list, ratings] = await Promise.all([getMany(st, keys), allRatings(st)]);
    const stars = new Map(ratings.map((r) => [r.email, r.stars]));
    return json({ comments: list.map((c) => ({ id: c.id, name: c.name, text: c.text, at: c.at, stars: stars.get(c.email) || 0, reply: c.reply ? { text: c.reply.text, at: c.reply.at } : null })) });
  }

  if (req.method === "POST") {
    const who = await verify(bearer(req));
    if (!who || who.role !== "user") return json({ error: "Please sign in to comment." }, 401);
    const b = await readBody(req);
    const text = cleanText(b && b.text, 1000);
    if (text.length < 2) return json({ error: "Comment is empty." }, 400);

    const ukey = "u/" + who.email;
    const user = (await st.get(ukey, { type: "json" })) || { email: who.email, name: who.name };
    if (user.lastCommentAt && Date.now() - Date.parse(user.lastCommentAt) < 20000) {
      return json({ error: "Please wait a few seconds before posting again." }, 429);
    }
    const now = new Date().toISOString();
    const key = eventKey("c/");
    const c = { id: key.slice(2), email: who.email, name: user.name || who.name, text, at: now };
    await st.setJSON(key, c);
    user.lastCommentAt = now;
    await st.setJSON(ukey, user);
    return json({ comment: { id: c.id, name: c.name, text: c.text, at: c.at } }, 201);
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/comments" };
