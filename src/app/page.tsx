import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Database, KeyRound, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { Ambience } from "@/components/ambience";
import { LandingMock } from "@/components/landing-mock";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // Already signed in? The httpOnly cookie holds a valid JWT → skip the landing.
  if (await getSession()) redirect("/dashboard");

  return (
    <div className="relative min-h-screen overflow-hidden">
      <Ambience />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 sm:px-10">
        {/* ── Nav ─────────────────────────────────────────────── */}
        <header className="flex items-center justify-between py-7">
          <Link href="/" aria-label="Cadence home">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link href="/login" className="btn-quiet">
              Log in
            </Link>
            <Link href="/signup" className="btn-primary">
              Sign up
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </Link>
          </nav>
        </header>

        {/* ── Hero ────────────────────────────────────────────── */}
        <main className="grid flex-1 items-center gap-16 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:py-0">
          <section>
            <p className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.28em] text-moss uppercase">
              <span className="h-px w-8 bg-moss/60" />A quieter to-do list
            </p>
            <h1 className="mt-6 font-display text-[clamp(2.9rem,6vw,4.9rem)] leading-[1.02] font-medium tracking-tight text-balance">
              Your day, kept in a{" "}
              <em className="font-medium text-clay italic">calmer cadence</em>.
            </h1>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ink-soft">
              A tiny, beautiful home for everything you need to do — private by
              default, with real accounts, encrypted passwords, and your tasks
              tucked safely away in Postgres.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="btn-primary px-6 py-3 text-[15px]"
              >
                Create a free account
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </Link>
              <Link href="/login" className="btn-quiet px-6 py-3 text-[15px]">
                I already have one
              </Link>
            </div>

            {/* Tech-trust chips — the stack under the hood. */}
            <ul className="mt-12 flex flex-wrap gap-x-6 gap-y-3 text-[13px] font-medium text-ink-soft">
              <li className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-clay" />
                bcrypt + JWT sessions
              </li>
              <li className="flex items-center gap-2">
                <Database className="h-4 w-4 text-moss" />
                PostgreSQL persistence
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-gilt" />
                Protected API routes
              </li>
            </ul>
          </section>

          {/* ── Product mock (animated) ─────────────────────────── */}
          <section className="relative hidden items-center justify-center sm:flex">
            <LandingMock />
          </section>
        </main>

        {/* ── Footer ──────────────────────────────────────────── */}
        <footer className="flex items-center justify-between border-t border-line/70 py-6 text-xs text-ink-soft">
          <span>Cadence — do the small things.</span>
          <span className="hidden sm:block">
            Next.js · PostgreSQL · Drizzle · JWT
          </span>
        </footer>
      </div>
    </div>
  );
}
