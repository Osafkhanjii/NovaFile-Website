/* POST /api/usage {id, v}
 * Anonymous usage count from the NovaFile app: a random ID and the app
 * version, at most once a day per copy. One record per ID, so the same
 * user is never counted twice. No IP address or country is stored. */
import { store, json, readBody } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = (await readBody(req)) || {};
  if (typeof b.id !== "string" || !/^[0-9a-f]{32}$/.test(b.id)) return json({ error: "Bad id." }, 400);
  if (typeof b.v !== "string" || !/^\d{1,3}\.\d{1,3}\.\d{1,4}$/.test(b.v)) return json({ error: "Bad version." }, 400);

  const st = store();
  const key = "i/" + b.id;
  const now = new Date().toISOString();
  let rec = await st.get(key, { type: "json" });
  if (!rec) {
    // onlyIfNew: two requests at the same moment still make one record.
    const r = await st.setJSON(key, { id: b.id, firstSeen: now, lastSeen: now, version: b.v, days: 1 }, { onlyIfNew: true });
    if (!r || r.modified !== false) return json({ ok: true });
    rec = await st.get(key, { type: "json" });
    if (!rec) return json({ error: "Try again." }, 503);
  }
  const newDay = String(rec.lastSeen).slice(0, 10) !== now.slice(0, 10);
  if (newDay || rec.version !== b.v) {
    await st.setJSON(key, { ...rec, lastSeen: now, version: b.v, days: (rec.days || 1) + (newDay ? 1 : 0) });
  }
  return json({ ok: true });
};

export const config = { path: "/api/usage" };
