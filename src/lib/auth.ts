import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

/* =====================================================================================
 * AUTH FLOW — how the pieces fit together
 * -------------------------------------------------------------------------------------
 * 1. SIGNUP / LOGIN  → the user's password is hashed with **bcrypt** (a slow, salted,
 *    one-way hash). Only the hash is stored — the plain-text password never reaches
 *    the database, so even a DB leak doesn't expose passwords.
 *
 * 2. After credentials check out, the server signs a **JWT** (JSON Web Token) with
 *    `jsonwebtoken`. The token payload contains only non-sensitive identity claims
 *    (`sub` = user id, `name`, `email`) plus standard `iat`/`exp` timestamps. It is
 *    signed with HS256 using `JWT_SECRET` from the environment — anyone tampering
 *    with the payload invalidates the signature.
 *
 * 3. The token is delivered two ways:
 *      • an **httpOnly, SameSite=Lax cookie** — used automatically by the browser app.
 *        httpOnly means JavaScript (and therefore XSS) can never read it, which is
 *        safer than `localStorage`.
 *      • returned in the JSON body — so API-style clients may instead send it as
 *        `Authorization: Bearer <token>` (this is the `localStorage`-style option).
 *    Both are supported by `getAuthUser` below.
 *
 * 4. PROTECTED ROUTES (every `/api/tasks/*` route and the dashboard page) call
 *    `verifySessionToken` / `getAuthUser`, which re-verifies the signature AND the
 *    expiry before any data is touched. No valid token → 401 / redirect to /login.
 * =================================================================================== */

/** Name of the httpOnly session cookie. */
export const SESSION_COOKIE = "cadence_session";

/** Session lifetime: 7 days (mirrored between JWT `exp` and cookie `maxAge`). */
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

/**
 * bcrypt cost factor. Higher = slower to compute = harder to brute-force.
 * 12 is a good modern default (~250ms/hash on typical hardware).
 */
const BCRYPT_ROUNDS = 12;

/** Claims we embed in the JWT. Keep it small and non-sensitive. */
export type SessionPayload = {
  /** Subject — the user's id. Standard JWT claim. */
  sub: string;
  name: string;
  email: string;
};

export type AuthUser = { id: string; name: string; email: string };

/* ----------------------------------------------------------------------------- */
/* Secrets                                                                       */
/* ----------------------------------------------------------------------------- */

/**
 * Reads the signing secret from the environment. Secrets are NEVER hardcoded —
 * see `.env.example`. If the secret is missing we fail loudly instead of
 * silently signing with a weak default.
 */
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "JWT_SECRET is not set. Copy .env.example to .env and provide a strong secret.",
    );
  }
  return secret;
}

/* ----------------------------------------------------------------------------- */
/* Password hashing (bcrypt)                                                     */
/* ----------------------------------------------------------------------------- */

/**
 * Hashes a plain-text password with bcrypt. `bcrypt.hash` generates a random
 * salt and embeds it in the resulting hash string, so two users with the same
 * password still get different hashes. This is IRREVERSIBLE — there is no way
 * to turn the hash back into the password.
 *
 * NOTE: bcrypt only considers the first 72 bytes of input; callers cap password
 * length at 100 characters so this never truncates meaningfully.
 */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

/**
 * Verifies a login attempt. `bcrypt.compare` re-hashes the candidate with the
 * salt stored inside `hash` and compares in constant time — we never store or
 * compare plain-text passwords anywhere.
 */
export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/* ----------------------------------------------------------------------------- */
/* JWT creation & verification (jsonwebtoken)                                    */
/* ----------------------------------------------------------------------------- */

/**
 * Creates a signed session JWT after signup/login succeeds.
 *
 * `jwt.sign(payload, secret, options)` produces a `header.payload.signature`
 * string. Here:
 *   - payload  → { sub, name, email }   (identity claims, nothing sensitive)
 *   - secret   → JWT_SECRET from env    (HS256 symmetric signature)
 *   - expiresIn→ 7 days                 (after which verification always fails)
 */
export function createSessionToken(payload: SessionPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: SESSION_TTL_SECONDS,
  });
}

/**
 * Verifies a token received from a client. `jwt.verify` checks BOTH the
 * signature (was this really signed by us / has it been tampered with?) and the
 * `exp` claim (has it expired?). Any failure — bad signature, expired, or
 * malformed — throws, which we convert to `null` ("no valid session").
 */
export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    // `jwt.verify` can (in theory) return a string payload if the token was
    // signed that way; guard against anything that isn't our object shape.
    if (typeof decoded !== "object" || decoded === null || !decoded.sub) {
      return null;
    }
    return decoded as jwt.JwtPayload & SessionPayload;
  } catch {
    return null;
  }
}

/* ----------------------------------------------------------------------------- */
/* Session cookie helpers                                                        */
/* ----------------------------------------------------------------------------- */

/**
 * Cookie attributes for the session token:
 *   - httpOnly → invisible to browser JavaScript (blocks token theft via XSS)
 *   - sameSite lax → not sent on cross-site POSTs (CSRF mitigation)
 *   - secure in production → only ever sent over HTTPS
 */
export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Clears the session cookie (logout). */
export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/* ----------------------------------------------------------------------------- */
/* Auth resolution — server components & protected API routes                    */
/* ----------------------------------------------------------------------------- */

/**
 * For SERVER COMPONENTS (e.g. the dashboard page): reads the session cookie
 * from the current request and returns the verified payload, or `null` if the
 * token is missing/invalid/expired. Callers should `redirect("/login")`.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/**
 * Extracts the bearer token from either source, giving priority to the
 * `Authorization: Bearer <jwt>` header (API clients) and falling back to the
 * httpOnly cookie (browser app).
 */
function readTokenFromRequest(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;
  return req.cookies.get(SESSION_COOKIE)?.value ?? null;
}

/**
 * For PROTECTED API ROUTES: verifies the JWT (signature + expiry) and loads the
 * matching user from the database. Returns `null` when the request is
 * unauthenticated — routes respond 401 before touching any task data.
 */
export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  const token = readTokenFromRequest(req);
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload?.sub) return null;

  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);

  return user ?? null;
}

/** Convenience 401 response shared by protected routes. */
export function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: "Unauthorized — sign in to continue." },
    { status: 401 },
  );
}

/* ----------------------------------------------------------------------------- */
/* Small validation helpers used by the auth routes                              */
/* ----------------------------------------------------------------------------- */

export function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function isValidEmail(email: string): boolean {
  // Pragmatic RFC-lite check: something @ something . something, no whitespace.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
