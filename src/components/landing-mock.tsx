"use client";

import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { Check, Plus } from "lucide-react";

/**
 * Animated product mock for the landing hero — a stylized task card with a
 * gentle spring physics tilt that follows the pointer, plus a slow bob.
 * Purely decorative (aria-hidden below the fold content lives in the hero).
 */
const SAMPLE_TASKS: { title: string; done: boolean }[] = [
  { title: "Book flights for the Lisbon trip", done: true },
  { title: "Sketch the new landing hero", done: true },
  { title: "Reply to Priya about Friday", done: false },
  { title: "Order more oat milk", done: false },
  { title: "Read 20 pages before bed", done: false },
];

export function LandingMock() {
  const ref = useRef<HTMLDivElement>(null);

  // Pointer position normalized to [-0.5, 0.5] drives a subtle 3D tilt.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rx = useSpring(useTransform(py, [-0.5, 0.5], [7, -7]), {
    stiffness: 120,
    damping: 16,
  });
  const ry = useSpring(useTransform(px, [-0.5, 0.5], [-9, 9]), {
    stiffness: 120,
    damping: 16,
  });

  function onPointerMove(e: React.PointerEvent) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    px.set((e.clientX - rect.left) / rect.width - 0.5);
    py.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function onPointerLeave() {
    px.set(0);
    py.set(0);
  }

  const doneCount = SAMPLE_TASKS.filter((t) => t.done).length;
  const pct = Math.round((doneCount / SAMPLE_TASKS.length) * 100);

  return (
    <div
      ref={ref}
      aria-hidden
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="relative w-full max-w-md [perspective:1200px]"
    >
      {/* Decorative ring behind the card */}
      <div className="absolute -top-14 -right-10 h-56 w-56 rounded-full border border-ink/10" />
      <div className="absolute -bottom-16 -left-12 h-72 w-72 rounded-full border border-ink/5" />

      {/* Ghost card for depth */}
      <div className="absolute inset-x-6 -bottom-7 top-10 rounded-[28px] border border-line bg-cream/60 shadow-warm" />

      <motion.div
        style={{
          rotateX: rx,
          rotateY: ry,
          transformStyle: "preserve-3d",
          animation: "bob 7s ease-in-out infinite",
        }}
        className="relative rounded-[28px] border border-line bg-cream p-6 shadow-float sm:p-7"
      >
        {/* Card header */}
        <div className="flex items-center justify-between [transform:translateZ(34px)]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-moss uppercase">
              Today
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              The good list
            </p>
          </div>
          <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-semibold text-ink-soft">
            {doneCount}/{SAMPLE_TASKS.length} done
          </span>
        </div>

        {/* Progress */}
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-paper [transform:translateZ(28px)]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1.2, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-moss"
          />
        </div>

        {/* Rows */}
        <ul className="mt-5 space-y-2.5 [transform:translateZ(20px)]">
          {SAMPLE_TASKS.map((task, i) => (
            <motion.li
              key={task.title}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 0.35 + i * 0.12,
                duration: 0.6,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex items-center gap-3 rounded-2xl border border-line/80 bg-paper/70 px-4 py-3"
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
                  task.done
                    ? "border-clay bg-clay"
                    : "border-ink/20 bg-transparent"
                }`}
              >
                {task.done && (
                  <Check className="h-3.5 w-3.5 text-cream" strokeWidth={3.5} />
                )}
              </span>
              <span
                className={`text-[15px] ${
                  task.done ? "text-ink-soft line-through" : "text-ink"
                }`}
              >
                {task.title}
              </span>
            </motion.li>
          ))}
        </ul>

        {/* Add row */}
        <div className="mt-5 flex items-center gap-3 [transform:translateZ(36px)]">
          <div className="flex-1 rounded-2xl border border-dashed border-ink/20 px-4 py-3 text-sm text-ink-soft/70">
            Add a task…
          </div>
          <span className="grid h-11 w-11 place-items-center rounded-full bg-clay text-cream shadow-[0_2px_0_rgba(120,42,16,0.35),0_12px_20px_-10px_rgba(193,75,42,0.9)]">
            <Plus className="h-5 w-5" strokeWidth={2.5} />
          </span>
        </div>
      </motion.div>
    </div>
  );
}
