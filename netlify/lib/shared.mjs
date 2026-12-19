/* Shared helpers for the NovaFile site functions.
 *
 * Storage: Netlify Blobs (store "novafile"), no external database.
 *   u/<email>          user record  {email, name, firstLogin, lastLogin, logins, downloads, lastCommentAt}
 *   l/<time>-<rand>    login event  {email, name, at, country}
 *   d/<time>-<rand>    download     {email|null, name|null, file, kind, at, country}
 *   c/<time>-<rand>    comment      {id, email, name, text, at}
 *   i/<random id>      app user     {id, firstSeen, lastSeen, version, days}
 *
 * Sessions are stateless HMAC-signed tokens. The signing key is generated
 * once on the server and kept in the store (meta/session-secret); the env
 * var SESSION_SECRET overrides it if set. Env vars on Netlify
 * (Site configuration > Environment variables):
 *   ADMIN_PASSWORD    optional; overrides the built-in admin password hash
 *   GOOGLE_CLIENT_ID  OAuth Web client ID used for Google sign-in
 */
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export function store() {
  return getStore({ name: "novafile", consistency: "strong" });
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function readBody(req) {
  try {
    const text = await req.text();
    if (text.length > 8192) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/* Sortable key: zero-padded epoch ms + random suffix. */
export function eventKey(prefix) {
  return prefix + String(Date.now()).padStart(14, "0") + "-" + crypto.randomBytes(4).toString("hex");
}

export function country(context) {
  return (context && context.geo && context.geo.country && context.geo.country.code) || "";
}

/* ---------- validation ---------- */
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

export function cleanText(s, max) {
  if (typeof s !== "string") return "";
  // Drop control characters except newline/tab, collapse runs of blank lines.
  return s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

export function cleanEmail(s) {
  const e = typeof s === "string" ? s.trim().toLowerCase() : "";
  return e.length <= 120 && EMAIL_RE.test(e) ? e : "";
}

/* ---------- signed tokens ---------- */
let cachedSecret = "";
async function secret() {
  if (cachedSecret) return cachedSecret;
  const env = process.env.SESSION_SECRET;
  if (env && env.length >= 16) return (cachedSecret = env);
  const st = store();
  let s = await st.get("meta/session-secret");
  if (!s) {
    // First use: create the key only if no other instance has just done so.
    const fresh = crypto.randomBytes(48).toString("base64url");
    await st.set("meta/session-secret", fresh, { onlyIfNew: true });
    s = await st.get("meta/session-secret");
  }
  return (cachedSecret = s);
}

function b64(buf) {
  return Buffer.from(buf).toString("base64url");
}

export async function sign(payload, ttlSeconds) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const mac = b64(crypto.createHmac("sha256", await secret()).update(body).digest());
  return body + "." + mac;
}

export async function verify(token) {
  if (typeof token !== "string" || token.length > 2048) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const want = crypto.createHmac("sha256", await secret()).update(body).digest();
  let got;
  try { got = Buffer.from(mac, "base64url"); } catch { return null; }
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  let data;
  try { data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!data || typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
  return data;
}

export function bearer(req) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

/* Admin requests carry a token signed with role "admin". */
export async function requireAdmin(req) {
  const t = await verify(bearer(req));
  return t && t.role === "admin" ? t : null;
}

/* ---------- admin access ----------
 * Only hashes live in this (public) repository. The password and the
 * secret admin address are kept by the owner in a local, git-ignored file.
 * ADMIN_PASSWORD (env var) overrides the built-in password hash if set. */
const ADMIN_PW_SALT = "1896f9a455528ca05d09d785d21ca3e7";
const ADMIN_PW_HASH = "53bfac68765eefb63afd92153bf8e3e93d3a9b31e169f8dca55ee36aa59d2bd7";
const ADMIN_PATH_HASH = "e6aed1eca267330d3262bce072bbd36b43b98d6d152797275a89d5b33b8c775a";

export function checkAdminPassword(given) {
  if (typeof given !== "string" || !given || given.length > 200) return false;
  if (process.env.ADMIN_PASSWORD) return safeEqual(given, process.env.ADMIN_PASSWORD);
  const got = crypto.scryptSync(given, Buffer.from(ADMIN_PW_SALT, "hex"), 32, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(got, Buffer.from(ADMIN_PW_HASH, "hex"));
}

export function isAdminPath(slug) {
  if (typeof slug !== "string" || !/^[0-9a-f]{32}$/.test(slug)) return false;
  const got = crypto.createHash("sha256").update(slug).digest();
  return crypto.timingSafeEqual(got, Buffer.from(ADMIN_PATH_HASH, "hex"));
}

export function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/* Read many JSON blobs by key, in parallel batches. */
export async function getMany(st, keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 50) {
    const part = await Promise.all(keys.slice(i, i + 50).map((k) => st.get(k, { type: "json" })));
    part.forEach((v) => v && out.push(v));
  }
  return out;
}

export async function listKeys(st, prefix) {
  const { blobs } = await st.list({ prefix });
  return blobs.map((b) => b.key).sort();
}

/* ---------- Google Sign-In ----------
 * The browser gets an ID token (JWT) from Google Identity Services.
 * Google's tokeninfo endpoint checks its signature and expiry; we then
 * check it was issued for our client ID and that the email is verified.
 * Env var: GOOGLE_CLIENT_ID (OAuth 2.0 Web client ID). */
/* Public OAuth Web client ID (Google Cloud project "NovaFile Website").
 * Client IDs are not secret; GOOGLE_CLIENT_ID overrides it if set. */
export const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID || "923466049358-mrh3opehhhauug73vpm2a9204rigedi7.apps.googleusercontent.com";

export async function verifyGoogle(credential) {
  const clientId = GOOGLE_CLIENT_ID;
  if (!clientId) throw Object.assign(new Error("Google sign-in is not configured."), { status: 503 });
  if (typeof credential !== "string" || credential.length < 100 || credential.length > 4096) return null;
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
  if (!r.ok) return null;
  const t = await r.json();
  const issOk = t.iss === "accounts.google.com" || t.iss === "https://accounts.google.com";
  const fresh = Number(t.exp) > Date.now() / 1000;
  if (!issOk || t.aud !== clientId || !fresh) return null;
  if (t.email_verified !== "true" && t.email_verified !== true) return null;
  const email = cleanEmail(t.email);
  if (!email) return null;
  return {
    sub: String(t.sub),
    email,
    name: cleanText(t.name || t.given_name || email.split("@")[0], 60).replace(/\s+/g, " "),
    picture: typeof t.picture === "string" && t.picture.startsWith("https://") ? t.picture : "",
  };
}

/* ---------- ratings (r/<email>: {email, name, stars, at, firstAt}) ---------- */
export async function allRatings(st) {
  return getMany(st, await listKeys(st, "r/"));
}

export function summary(list) {
  const count = list.length;
  const sum = list.reduce((n, r) => n + (Number(r.stars) || 0), 0);
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0 };
}
