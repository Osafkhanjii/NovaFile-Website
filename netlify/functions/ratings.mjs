/* GET  /api/ratings            -> {average, count, mine}  (mine only with a Bearer token)
 * POST   /api/ratings {stars}  -> first rating (signed-in Google users); 0.5..5 in half steps
 * PUT    /api/ratings {stars}  -> change your own rating
 * DELETE /api/ratings          -> remove your own rating
 * One rating per account: a second POST is refused; changes go through PUT. */
import { store, json, readBody, verify, bearer, allRatings, summary } from "../lib/shared.mjs";

async function readMine(st, key) {
  const r = await st.get(key, { type: "json" });
  return r ? r.stars : 0;
}

export default async (req) => {
  const st = store();
  const who = await verify(bearer(req));
  const user = who && who.role === "user" ? who : null;

  if (req.method === "GET") {
    const list = await allRatings(st);
    const mine = user ? list.find((r) => r.email === user.email) : null;
    return json({ ...summary(list), mine: mine ? mine.stars : 0 });
  }

  if (req.method === "POST") {
    if (!user) return json({ error: "Please sign in with Google to rate." }, 401);
    const b = await readBody(req);
    const stars = Number(b && b.stars);
    if (!(stars >= 0.5 && stars <= 5) || Math.round(stars * 2) !== stars * 2) {
      return json({ error: "Rating must be between 0.5 and 5 stars." }, 400);
    }
    const key = "r/" + user.email;
    const now = new Date().toISOString();
    // One rating per account, ever: onlyIfNew makes a second write fail.
    const res = await st.setJSON(key, { email: user.email, name: user.name, stars, at: now }, { onlyIfNew: true });
    if (res && res.modified === false) {
      const old = await st.get(key, { type: "json" });
      return json({ error: "You have already rated NovaFile.", mine: old ? old.stars : 0 }, 409);
    }
    const list = await allRatings(st);
    return json({ ...summary(list), mine: stars });
  }

  if (req.method === "PUT" || req.method === "DELETE") {
    if (!user) return json({ error: "Please sign in with Google to rate." }, 401);
    const key = "r/" + user.email;
    const old = await st.get(key, { type: "json" });
    if (!old) return json({ error: "You have not rated yet." }, 404);
    if (req.method === "DELETE") {
      await st.delete(key);
    } else {
      const b = await readBody(req);
      const stars = Number(b && b.stars);
      if (!(stars >= 0.5 && stars <= 5) || Math.round(stars * 2) !== stars * 2) {
        return json({ error: "Rating must be between 0.5 and 5 stars." }, 400);
      }
      await st.setJSON(key, { ...old, name: user.name, stars, editedAt: new Date().toISOString() });
    }
    const list = await allRatings(st);
    return json({ ...summary(list), mine: req.method === "DELETE" ? 0 : Number((await readMine(st, key)) || 0) });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/ratings" };
