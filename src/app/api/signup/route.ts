import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  attachSessionCookie,
  createSessionToken,
  hashPassword,
  isValidEmail,
  normalizeEmail,
} from "@/lib/auth";

/**
 * POST /api/signup
 * Creates a new account. The password is hashed with bcrypt BEFORE it is stored —
 * the plain-text password is never persisted. On success we sign a session JWT,
 * set it as an httpOnly cookie, and also return it in the body so API clients
 * can store it (e.g. localStorage) and use the `Authorization: Bearer` header.
 *
 * Request:  { name: string, email: string, password: string }
 * Response: 201 { user: { id, name, email }, token }   (cookie set)
 * Errors:   400 validation · 409 email already registered
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  // Server-side validation (never trust the client).
  if (!name || name.length > 80) {
    return NextResponse.json(
      { error: "Please enter your name." },
      { status: 400 },
    );
  }
  if (!isValidEmail(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 },
    );
  }
  // 8 chars minimum; bcrypt only reads the first 72 bytes so we cap at 100
  // characters (still well above 72 bytes of meaningful entropy for any sane input).
  if (password.length < 8 || password.length > 100) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 },
    );
  }

  // Friendly duplicate check (the unique index in the DB is the final guard).
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length > 0) {
    return NextResponse.json(
      { error: "An account with that email already exists." },
      { status: 409 },
    );
  }

  /* ── Hash the password with bcrypt ──────────────────────────────────────────
   * One-way salted hashing happens HERE, before anything touches the database.
   * We store `passwordHash`, never `password`. */
  const passwordHash = await hashPassword(password);

  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .returning({ id: users.id, name: users.name, email: users.email });

  /* ── Sign a JWT session ───────────────────────────────────────────────────── */
  const token = createSessionToken({
    sub: user.id,
    name: user.name,
    email: user.email,
  });

  const res = NextResponse.json({ user, token }, { status: 201 });
  attachSessionCookie(res, token); // httpOnly cookie for the browser app
  return res;
}
