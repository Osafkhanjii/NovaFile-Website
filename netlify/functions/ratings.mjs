/* GET  /api/ratings            -> {average, count, mine}  (mine only with a Bearer token)
 * POST /api/ratings {stars}    -> signed-in (Google) visitors only; 0.5..5 in half steps.
 * One rating per account: rating again replaces the earlier one. */
import { store, json, readBody, verify, bearer, allRatings, summary } from "../lib/shared.mjs";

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
    const old = await st.get(key, { type: "json" });
    const now = new Date().toISOString();
    await st.setJSON(key, { email: user.email, name: user.name, stars, at: now, firstAt: (old && old.firstAt) || now });
    const list = await allRatings(st);
    return json({ ...summary(list), mine: stars });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/ratings" };
