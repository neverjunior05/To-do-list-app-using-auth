import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Database schema for Cadence (Drizzle ORM + PostgreSQL).
 *
 * users — one row per account. Passwords are stored ONLY as bcrypt hashes
 *         (see `passwordHash`) — plain-text passwords never touch the DB.
 * tasks — one row per to-do item, owned by a user via `userId` (cascades
 *         on delete so removing a user also removes their tasks).
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  /** bcrypt hash (cost 12) of the user's password — never the password itself. */
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Owner of the task — every query is scoped by this column (multi-tenancy). */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 280 }).notNull(),
    completed: boolean("completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("tasks_user_id_idx").on(t.userId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  user: one(users, { fields: [tasks.userId], references: [users.id] }),
}));

/** Inferred row types shared by the server and the API layer. */
export type UserRow = typeof users.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
