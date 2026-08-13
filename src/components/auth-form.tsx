"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";

type Mode = "login" | "signup";

/**
 * Shared client form for /login and /signup.
 *
 * AUTH FLOW (client side): on submit it POSTs JSON to the matching REST
 * endpoint (`/api/login` or `/api/signup`). The server verifies/creates the
 * account with bcrypt, signs a JWT, and sets it as an httpOnly cookie on the
 * response — the browser stores and sends it automatically from then on, so
 * the client never touches the token. (The token is also present in the JSON
 * response for API clients that prefer `Authorization: Bearer` + localStorage.)
 */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    // Fast client-side validation (the server re-validates everything).
    if (isSignup && !name.trim()) return setError("Please enter your name.");
    if (!email.trim()) return setError("Please enter your email.");
    if (password.length < 8)
      return setError("Password must be at least 8 characters.");

    setLoading(true);
    try {
      const res = await fetch(`/api/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isSignup ? { name, email, password } : { email, password },
        ),
      });
      const data = await res.json().catch(() => ({} as { error?: string }));

      if (!res.ok) {
        setError(data.error ?? "Something went wrong — please try again.");
        return;
      }

      // Success: the session JWT now lives in an httpOnly cookie set by the
      // server. Head straight to the protected dashboard.
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Network error — please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card w-full p-7 sm:p-10">
      {/* Header */}
      <p className="text-[11px] font-semibold tracking-[0.28em] text-moss uppercase">
        {isSignup ? "Create your account" : "Welcome back"}
      </p>
      <h1 className="mt-3 font-display text-[clamp(1.9rem,5vw,2.5rem)] leading-tight font-medium tracking-tight">
        {isSignup ? (
          <>
            Begin your <em className="text-clay italic">cadence</em>.
          </>
        ) : (
          <>
            Good to <em className="text-clay italic">see you</em>.
          </>
        )}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        {isSignup
          ? "One calm list for everything that matters. Your password is hashed with bcrypt — never stored in plain text."
          : "Sign in to pick up right where you left off."}
      </p>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-clay/30 bg-clay/8 px-4 py-3 text-sm font-medium text-clay-deep"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
        {isSignup && (
          <div>
            <label
              htmlFor="name"
              className="mb-1.5 block text-[13px] font-semibold text-ink"
            >
              Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft/70" />
              <input
                id="name"
                type="text"
                autoComplete="name"
                placeholder="Ada Lovelace"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field pl-11"
                maxLength={80}
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-[13px] font-semibold text-ink"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft/70" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field pl-11"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label
              htmlFor="password"
              className="block text-[13px] font-semibold text-ink"
            >
              Password
            </label>
            {isSignup && (
              <span className="text-[11px] text-ink-soft">min. 8 characters</span>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft/70" />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field pr-11 pl-11"
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-ink-soft/70 transition hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="h-4.5 w-4.5" />
              ) : (
                <Eye className="h-4.5 w-4.5" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3 text-[15px]"
        >
          {loading ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
          ) : (
            <>
              {isSignup ? "Create account" : "Sign in"}
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </>
          )}
        </button>
      </form>

      {/* Swap between the two modes */}
      <p className="mt-7 border-t border-line/70 pt-5 text-center text-sm text-ink-soft">
        {isSignup ? "Already have an account?" : "New to Cadence?"}{" "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className="font-semibold text-clay transition hover:text-clay-deep"
        >
          {isSignup ? "Sign in" : "Create one"}
        </Link>
      </p>
    </div>
  );
}
