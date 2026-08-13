import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { Ambience } from "@/components/ambience";

/** Shared chrome for /login and /signup. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <Ambience />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-xl flex-col px-5 py-6">
        <header className="flex items-center justify-between">
          <Link href="/" className="btn-quiet -ml-3">
            <ArrowLeft className="h-4 w-4" />
            Home
          </Link>
          <Link href="/" aria-label="Cadence home">
            <Logo />
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
