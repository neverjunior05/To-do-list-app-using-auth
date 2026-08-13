import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { getAuthUser, unauthorized } from "@/lib/auth";

/**
 * PATCH /api/tasks/:id
 * PROTECTED — updates a task owned by the authenticated user. Used to toggle
 * completion (`{ completed: boolean }`) and supports renaming (`{ title }`).
 *
 * The WHERE clause matches BOTH the task id AND the caller's userId, so a user
 * can never modify another user's task — an id that isn't theirs simply 404s.
 *
 * Response: 200 { task: Task }
 * Errors:   400 validation · 401 unauthorized · 404 not found (or not yours)
 */

// Route params are async in the App Router (Next 15+).
type Ctx = { params: Promise<{ id: string }> };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const user = await getAuthUser(req);
  if (!user) return unauthorized(); // JWT verified before anything else

  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Build the partial update — only fields that were actually provided.
  const updates: Partial<{ completed: boolean; title: string }> = {};
  if (body.completed !== undefined) {
    if (typeof body.completed !== "boolean") {
      return NextResponse.json(
        { error: "`completed` must be a boolean." },
        { status: 400 },
      );
    }
    updates.completed = body.completed;
  }
  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 280) {
      return NextResponse.json(
        { error: "Task title must be 1–280 characters." },
        { status: 400 },
      );
    }
    updates.title = title;
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "Nothing to update — send `completed` and/or `title`." },
      { status: 400 },
    );
  }

  // Ownership is enforced in the query itself: id AND userId must both match.
  const [task] = await db
    .update(tasks)
    .set({ ...updates, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning();

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }
  return NextResponse.json({ task });
}

/**
 * DELETE /api/tasks/:id
 * PROTECTED — deletes a task owned by the authenticated user.
 *
 * Response: 200 { ok: true, id }
 * Errors:   401 unauthorized · 404 not found (or not yours)
 */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const user = await getAuthUser(req);
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  // Same ownership guard as PATCH — delete only succeeds for your own task.
  const deleted = await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning({ id: tasks.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
