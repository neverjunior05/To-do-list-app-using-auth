import { Check } from "lucide-react";

/** App wordmark — clay coin with a check, paired with the display serif. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-clay shadow-[0_2px_0_rgba(120,42,16,0.4),0_8px_16px_-8px_rgba(193,75,42,0.8)]">
        <Check className="h-4.5 w-4.5 text-cream" strokeWidth={3.25} />
      </span>
      {!compact && (
        <span className="font-display text-[22px] font-semibold tracking-tight text-ink">
          Cadence
        </span>
      )}
    </span>
  );
}
