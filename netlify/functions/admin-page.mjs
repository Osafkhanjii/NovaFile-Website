/* GET /a/<secret> -> admin dashboard page.
 * Only the owner's secret address (its SHA-256 is stored, not the address)
 * returns the page; every other /a/... address gets the normal 404 page.
 * There is no /admin or /admin.html. */
import { isAdminPath } from "../lib/shared.mjs";
import { ADMIN_HTML } from "../lib/admin-page.mjs";

export default async (req) => {
  const slug = new URL(req.url).pathname.split("/").filter(Boolean)[1] || "";
  if (!isAdminPath(slug)) {
    const page = await fetch(new URL("/404.html", req.url)).then((r) => (r.ok ? r.text() : "Not found")).catch(() => "Not found");
    return new Response(page, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return new Response(ADMIN_HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
    },
  });
};

export const config = { path: "/a/*" };
