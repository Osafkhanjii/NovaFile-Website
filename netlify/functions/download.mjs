/* POST /api/download {file, kind, token?}
 * Records one installer download. Sent with navigator.sendBeacon, so the
 * optional session token travels in the body instead of a header.
 * Visitors who are not signed in are counted as anonymous. */
import { store, json, readBody, cleanText, verify, eventKey, country } from "../lib/shared.mjs";

const KINDS = new Set(["main", "mirror", "zip"]);

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = (await readBody(req)) || {};
  const file = cleanText(b.file, 120) || "unknown";
  const kind = KINDS.has(b.kind) ? b.kind : "main";
  const who = b.token ? await verify(b.token) : null;
  const user = who && who.role === "user" ? who : null;

  const st = store();
  const now = new Date().toISOString();
  await st.setJSON(eventKey("d/"), {
    email: user ? user.email : null,
    name: user ? user.name : null,
    file, kind, at: now, country: country(context),
  });
  if (user) {
    const key = "u/" + user.email;
    const rec = await st.get(key, { type: "json" });
    if (rec) {
      rec.downloads = (rec.downloads || 0) + 1;
      rec.lastDownload = now;
      await st.setJSON(key, rec);
    }
  }
  return json({ ok: true });
};

export const config = { path: "/api/download" };
