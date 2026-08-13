import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

/**
 * POST /api/logout
 * Ends the session by expiring the httpOnly JWT cookie. (JWTs themselves are
 * stateless — since ours are short-lived, clearing the cookie is sufficient.
 * See README "Future Improvements" for a token blocklist/refresh-token design.)
 */
export async function POST() {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
