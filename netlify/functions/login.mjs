/* POST /api/login {credential} -> {token, name, email, picture}
 * Visitor sign-in for commenting. Only a real, verified Google account
 * is accepted: the credential is a Google ID token checked on the server.
 * Every sign-in is recorded for the admin dashboard. */
import { store, json, readBody, sign, eventKey, country, verifyGoogle } from "../lib/shared.mjs";

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = await readBody(req);
  let g;
  try {
    g = await verifyGoogle(b && b.credential);
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
  if (!g) return json({ error: "Google sign-in could not be verified. Please try again." }, 401);

  const st = store();
  const now = new Date().toISOString();
  const key = "u/" + g.email;
  const user = (await st.get(key, { type: "json" })) || { email: g.email, firstLogin: now, logins: 0, downloads: 0 };
  user.name = g.name;
  user.googleId = g.sub;
  user.picture = g.picture;
  user.lastLogin = now;
  user.logins = (user.logins || 0) + 1;
  await st.setJSON(key, user);
  await st.setJSON(eventKey("l/"), { email: g.email, name: g.name, at: now, country: country(context) });

  return json({
    token: await sign({ role: "user", email: g.email, name: g.name }, 60 * 60 * 24 * 90),
    name: g.name, email: g.email, picture: g.picture,
  });
};

export const config = { path: "/api/login" };
