/* GET /api/config -> public settings the pages need (Google client ID). */
import { json } from "../lib/shared.mjs";

export default async () => json({ googleClientId: process.env.GOOGLE_CLIENT_ID || "" });

export const config = { path: "/api/config" };
