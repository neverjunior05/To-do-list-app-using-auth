import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { getAuthUser, unauthorized } from "@/lib/auth";

/**
 * GET /api/tasks
 * PROTECTED — verifies the session JWT (cookie or Bearer header) before
 * returning anything, then fetches ONLY the calling user's tasks.
 *
 * Response: 200 { tasks: Task[] }   (newest first)
 * Errors:   401 missing/invalid/expired token
 */
export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorized();

  // Tasks are strictly scoped by userId — no token, no data, no exceptions.
  const rows = await db
    .select()
    .from(tasks)
    .where(eq(tasks.userId, user.id))
    .orderBy(desc(tasks.createdAt));

  return NextResponse.json({ tasks: rows });
}

/**
 * POST /api/tasks
 * PROTECTED — adds a new task owned by the authenticated user.
 *
 * Request:  { title: string }   (1–280 chars)
 * Response: 201 { task: Task }
 * Errors:   400 validation · 401 unauthorized
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  const title =
    body && typeof body.title === "string" ? body.title.trim() : "";

  if (!title || title.length > 280) {
    return NextResponse.json(
      { error: "Task title must be 1–280 characters." },
      { status: 400 },
    );
  }

  const [task] = await db
    .insert(tasks)
    .values({ userId: user.id, title })
    .returning();

  return NextResponse.json({ task }, { status: 201 });
}
