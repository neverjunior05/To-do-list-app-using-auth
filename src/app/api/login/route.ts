import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  attachSessionCookie,
  createSessionToken,
  normalizeEmail,
  verifyPassword,
} from "@/lib/auth";

/**
 * POST /api/login
 * Verifies email + password against the stored bcrypt hash, then issues a
 * signed JWT session (httpOnly cookie + token in the response body).
 *
 * Request:  { email: string, password: string }
 * Response: 200 { user: { id, name, email }, token }   (cookie set)
 * Errors:   400 validation · 401 invalid credentials
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  /* ── Verify credentials ─────────────────────────────────────────────────────
   * `bcrypt.compare` re-hashes the submitted password using the salt embedded in
   * the stored hash and compares — we never compare plain text.
   *
   * SECURITY: the same generic message is returned whether the email doesn't
   * exist or the password is wrong, so attackers can't enumerate accounts.
   * We also run a dummy compare for unknown users to keep timing uniform. */
  const hashToCheck =
    user?.passwordHash ??
    "$2b$12$eImiTXuWVxfM37uY4JANjQ.lfM7iX1Sy4M0N/e0V1e6u1lK0.V6e"; // known bcrypt hash
  const ok = await verifyPassword(password, hashToCheck);

  if (!user || !ok) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  /* ── Credentials good → create signed JWT session ── */
  const token = createSessionToken({
    sub: user.id,
    name: user.name,
    email: user.email,
  });

  const res = NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email },
    token,
  });
  attachSessionCookie(res, token); // httpOnly cookie for the browser app
  return res;
}
