import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { TaskApp, type TaskModel } from "@/components/task-app";

export const dynamic = "force-dynamic";

/**
 * /dashboard — PROTECTED ROUTE.
 *
 * The session JWT (httpOnly cookie) is verified on the server BEFORE any of
 * this page renders. No token / expired token / tampered token → redirect to
 * /login. The client can never see this page (or its data) unauthenticated.
 */
export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // The JWT holds identity claims, but we confirm the user still exists.
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);
  if (!user) redirect("/login");

  // First paint comes with tasks already loaded (no loading flicker); the
  // client then talks to the REST API (POST/PATCH/DELETE /api/tasks) for edits.
  const rows = await db
    .select()
    .from(tasks)
    .where(eq(tasks.userId, user.id))
    .orderBy(desc(tasks.createdAt));

  const initialTasks: TaskModel[] = rows.map((t) => ({
    id: t.id,
    title: t.title,
    completed: t.completed,
    createdAt: t.createdAt.toISOString(),
  }));

  return <TaskApp user={user} initialTasks={initialTasks} />;
}
