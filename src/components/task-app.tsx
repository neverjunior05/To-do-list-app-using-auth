"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Coffee,
  Eraser,
  Loader2,
  LogOut,
  NotepadText,
  Plus,
  Trash2,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Ambience } from "@/components/ambience";

/** Serializable task shape passed from server → client. */
export type TaskModel = {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
};

type Filter = "all" | "active" | "completed";

type Props = {
  user: { id: string; name: string; email: string };
  initialTasks: TaskModel[];
};

/**
 * The protected to-do dashboard.
 *
 * Every mutation talks to the backend REST API with `fetch`:
 *   POST   /api/tasks        → add
 *   PATCH  /api/tasks/:id    → toggle complete
 *   DELETE /api/tasks/:id    → remove
 *   GET    /api/tasks        → resync
 * Each request carries the session JWT automatically via the httpOnly cookie;
 * a 401 response means the token expired → bounce back to /login.
 * Updates are OPTIMISTIC: the UI changes instantly and rolls back on failure.
 */
export function TaskApp({ user, initialTasks }: Props) {
  const router = useRouter();

  const [tasks, setTasks] = useState<TaskModel[]>(initialTasks);
  const [filter, setFilter] = useState<Filter>("all");
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  // Greeting + date are computed client-side (user's timezone), after mount,
  // to avoid server/client hydration mismatches.
  const [greeting, setGreeting] = useState("Hello");
  const [dateLine, setDateLine] = useState("");
  useEffect(() => {
    const now = new Date();
    const h = now.getHours();
    setGreeting(
      h < 5
        ? "Burning the midnight oil"
        : h < 12
          ? "Good morning"
          : h < 17
            ? "Good afternoon"
            : h < 22
              ? "Good evening"
              : "Up late",
    );
    setDateLine(
      now
        .toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })
        .toUpperCase(),
    );
  }, []);

  const firstName = user.name.trim().split(/\s+/)[0] ?? user.name;

  /* ── Derived state ──────────────────────────────────────────────────── */
  const counts = useMemo(
    () => ({
      all: tasks.length,
      active: tasks.filter((t) => !t.completed).length,
      completed: tasks.filter((t) => t.completed).length,
    }),
    [tasks],
  );
  const visible = useMemo(
    () =>
      tasks.filter((t) =>
        filter === "all"
          ? true
          : filter === "active"
            ? !t.completed
            : t.completed,
      ),
    [tasks, filter],
  );
  const pct =
    counts.all === 0 ? 0 : Math.round((counts.completed / counts.all) * 100);

  /* ── Helpers ────────────────────────────────────────────────────────── */
  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }

  /** Shared fetch wrapper: any 401 means the JWT expired → back to /login. */
  async function api(url: string, init?: RequestInit) {
    const res = await fetch(url, init);
    if (res.status === 401) {
      router.replace("/login");
      router.refresh();
      throw new Error("unauthorized");
    }
    return res;
  }

  async function resync() {
    try {
      const res = await api("/api/tasks");
      const data = (await res.json()) as { tasks: TaskModel[] };
      setTasks(data.tasks);
    } catch {
      /* toast already shown by caller where relevant */
    }
  }

  /* ── Add task (POST /api/tasks) ─────────────────────────────────────── */
  async function addTask(e: FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || busy) return;

    setBusy(true);
    setNewTitle("");

    // Optimistic placeholder with a temporary id.
    const temp: TaskModel = {
      id: `temp-${Date.now()}`,
      title,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [temp, ...prev]);

    try {
      const res = await api("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = (await res.json()) as { task?: TaskModel; error?: string };
      if (!res.ok || !data.task) throw new Error(data.error);
      // Swap the temp row for the real, database-backed task.
      setTasks((prev) =>
        prev.map((t) => (t.id === temp.id ? { ...data.task! } : t)),
      );
    } catch (err) {
      if ((err as Error).message !== "unauthorized") {
        setTasks((prev) => prev.filter((t) => t.id !== temp.id));
        setNewTitle(title); // don't lose what they typed
        showToast("Couldn't add that task — try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  /* ── Toggle complete (PATCH /api/tasks/:id) ─────────────────────────── */
  async function toggleTask(task: TaskModel) {
    const next = !task.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: next } : t)),
    );
    try {
      const res = await api(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: next }),
      });
      if (!res.ok) throw new Error();
    } catch (err) {
      if ((err as Error).message !== "unauthorized") {
        // Roll back the optimistic toggle.
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, completed: !next } : t,
          ),
        );
        showToast("Couldn't update that task — try again.");
      }
    }
  }

  /* ── Delete (DELETE /api/tasks/:id) ─────────────────────────────────── */
  async function removeTask(id: string) {
    const index = tasks.findIndex((t) => t.id === id);
    const removed = tasks[index];
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      const res = await api(`/api/tasks/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error();
    } catch (err) {
      if ((err as Error).message !== "unauthorized" && removed) {
        // Put the task back where it was.
        setTasks((prev) => {
          const copy = [...prev];
          copy.splice(Math.min(index, copy.length), 0, removed);
          return copy;
        });
        showToast("Couldn't delete that task — try again.");
      }
    }
  }

  /* ── Clear completed ────────────────────────────────────────────────── */
  async function clearCompleted() {
    const done = tasks.filter((t) => t.completed);
    if (done.length === 0) return;
    setTasks((prev) => prev.filter((t) => !t.completed));
    try {
      const results = await Promise.all(
        done.map((t) =>
          api(`/api/tasks/${t.id}`, { method: "DELETE" }).then((r) => r.ok),
        ),
      );
      if (results.some((ok) => !ok)) throw new Error();
    } catch {
      await resync();
      showToast("Some completed tasks couldn't be cleared.");
    }
  }

  /* ── Logout (POST /api/logout) ──────────────────────────────────────── */
  const [loggingOut, setLoggingOut] = useState(false);
  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/logout", { method: "POST" }); // expires the JWT cookie
    } finally {
      router.replace("/");
      router.refresh();
    }
  }

  const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "completed", label: "Completed" },
  ];

  return (
    <div className="relative min-h-screen">
      <Ambience />

      {/* ── Navbar ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-1 sm:gap-2">
            {/* Logged-in user */}
            <div className="flex items-center gap-2.5 rounded-full border border-line bg-cream py-1 pr-3.5 pl-1">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-moss text-[12px] font-bold text-cream">
                {firstName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-28 truncate text-[13px] font-semibold text-ink">
                {user.name}
              </span>
            </div>
            {/* Logout */}
            <button
              onClick={logout}
              disabled={loggingOut}
              className="btn-quiet"
              title="Log out"
              aria-label="Log out"
            >
              {loggingOut ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <LogOut className="h-4.5 w-4.5" />
              )}
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Main column ────────────────────────────────────────────── */}
      <main className="relative z-10 mx-auto w-full max-w-2xl px-5 pt-10 pb-28 sm:pt-14">
        {/* Date + greeting */}
        <p className="text-[11px] font-semibold tracking-[0.28em] text-moss uppercase">
          {dateLine || "Today"}
        </p>
        <h1 className="mt-3 font-display text-[clamp(2rem,5.5vw,3.1rem)] leading-[1.06] font-medium tracking-tight">
          {greeting},{" "}
          <em className="text-clay italic">{firstName}</em>.
        </h1>

        {/* Progress */}
        {counts.all > 0 && (
          <div className="mt-7">
            <div className="flex items-baseline justify-between text-[13px] font-medium text-ink-soft">
              <span>
                {counts.completed} of {counts.all} complete
              </span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/70">
              <motion.div
                className="h-full rounded-full bg-moss"
                initial={false}
                animate={{ width: `${pct}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 22 }}
              />
            </div>
          </div>
        )}

        {/* Add task (POST /api/tasks) */}
        <form
          onSubmit={addTask}
          className="mt-8 flex items-center gap-2 rounded-2xl border border-line bg-cream p-2 shadow-warm transition-shadow focus-within:shadow-float focus-within:ring-4 focus-within:ring-clay/10"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a task…"
            aria-label="New task title"
            maxLength={280}
            className="min-w-0 flex-1 bg-transparent px-3.5 py-2 text-[15.5px] text-ink outline-none placeholder:text-ink-soft/55"
          />
          <button
            type="submit"
            disabled={busy || !newTitle.trim()}
            className="btn-primary rounded-xl px-4 py-2.5"
          >
            {busy ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
            ) : (
              <Plus className="h-4.5 w-4.5" strokeWidth={2.75} />
            )}
            <span className="hidden sm:inline">Add task</span>
          </button>
        </form>

        {/* Filter tabs + remaining counter */}
        <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter tasks"
            className="flex items-center gap-1 rounded-full border border-line bg-cream p-1 shadow-[0_1px_0_rgba(54,42,28,0.05)]"
          >
            {FILTERS.map(({ key, label }) => {
              const selected = filter === key;
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(key)}
                  className="relative rounded-full px-3.5 py-1.5 text-[13px] font-semibold outline-none"
                >
                  {selected && (
                    <motion.span
                      layoutId="filter-pill"
                      transition={{
                        type: "spring",
                        stiffness: 480,
                        damping: 38,
                      }}
                      className="absolute inset-0 rounded-full bg-ink"
                    />
                  )}
                  <span
                    className={`relative z-10 transition-colors duration-200 ${
                      selected
                        ? "text-cream"
                        : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {label}
                    <span className="ml-1.5 tabular-nums opacity-70">
                      {counts[key]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Task counter — "3 tasks remaining" */}
          <p className="text-[13px] font-medium text-ink-soft">
            {counts.active === 0 && counts.all > 0
              ? "Nothing left — take a breath."
              : `${counts.active} task${counts.active === 1 ? "" : "s"} remaining`}
          </p>
        </div>

        {/* Task list */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.ul layout className="mt-4 space-y-2.5">
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onToggle={() => toggleTask(task)}
                  onDelete={() => removeTask(task.id)}
                />
              ))}
            </AnimatePresence>
          </motion.ul>
        </AnimatePresence>

        {/* Empty states */}
        {visible.length === 0 && (
          <motion.div
            key={`empty-${filter}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 flex flex-col items-center rounded-3xl border border-dashed border-line bg-cream/60 px-6 py-14 text-center"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full bg-paper text-ink-soft">
              {filter === "active" && counts.all > 0 ? (
                <Coffee className="h-5.5 w-5.5" />
              ) : (
                <NotepadText className="h-5.5 w-5.5" />
              )}
            </span>
            <p className="mt-4 font-display text-xl font-medium">
              {counts.all === 0 ? (
                <>
                  Your list is a{" "}
                  <em className="text-clay italic">blank page</em>.
                </>
              ) : filter === "active" ? (
                <>
                  Everything&rsquo;s done.{" "}
                  <em className="text-clay italic">Enjoy the quiet.</em>
                </>
              ) : (
                <>
                  Nothing here{" "}
                  <em className="text-clay italic">yet</em>.
                </>
              )}
            </p>
            <p className="mt-1.5 text-sm text-ink-soft">
              {counts.all === 0
                ? "Add your first task above and find your rhythm."
                : filter === "completed"
                  ? "Finished tasks will land here."
                  : "Switch tabs to see the rest of your list."}
            </p>
          </motion.div>
        )}

        {/* Clear completed */}
        <AnimatePresence>
          {counts.completed > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-7 flex justify-end"
            >
              <button
                onClick={clearCompleted}
                className="btn-quiet text-[13px] text-ink-soft hover:text-clay"
              >
                <Eraser className="h-4 w-4" />
                Clear completed ({counts.completed})
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Error toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-cream shadow-float"
          >
            <AlertTriangle className="h-4 w-4 text-gilt" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── A single task row ───────────────────────────────────────────────────── */
function TaskRow({
  task,
  onToggle,
  onDelete,
}: {
  task: TaskModel;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 32, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className="group flex items-center gap-3.5 rounded-2xl border border-line bg-cream px-4 py-3.5 shadow-[0_1px_0_rgba(54,42,28,0.05)] transition-shadow duration-300 hover:shadow-warm"
    >
      {/* Custom animated checkbox (PATCH /api/tasks/:id) */}
      <button
        onClick={onToggle}
        role="checkbox"
        aria-checked={task.completed}
        aria-label={task.completed ? "Mark as not done" : "Mark as done"}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-all duration-300 ${
          task.completed
            ? "scale-100 border-clay bg-clay shadow-[0_4px_10px_-4px_rgba(193,75,42,0.7)]"
            : "border-ink/25 bg-transparent hover:scale-105 hover:border-clay/70"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
          <motion.path
            d="M5.5 12.5l4 4L18.5 7"
            stroke="var(--color-cream)"
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: task.completed ? 1 : 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      </button>

      {/* Title with animated strike-through */}
      <span
        className="task-title min-w-0 flex-1 text-[15.5px] break-words"
        data-done={task.completed}
      >
        {task.title}
      </span>

      {/* Delete (DELETE /api/tasks/:id) — reveals on hover/focus */}
      <button
        onClick={onDelete}
        aria-label="Delete task"
        className="rounded-full p-1.5 text-ink-soft/60 opacity-0 transition-all duration-200 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-clay/10 hover:text-clay focus:opacity-100 focus:outline-none"
      >
        <Trash2 className="h-4.5 w-4.5" />
      </button>
    </motion.li>
  );
}
