/* GET /api/config -> public settings the pages need (Google client ID). */
import { json, GOOGLE_CLIENT_ID } from "../lib/shared.mjs";

export default async () => json({ googleClientId: GOOGLE_CLIENT_ID });

export const config = { path: "/api/config" };
