// Orçamento Mensal — schema.
//
// Money is stored as integer cents (centavos) to avoid float rounding.
// A budget belongs to one calendar month ("2026-12"); transactions carry a
// plain calendar date ("2026-12-05") with no timezone conversion.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const budgets = sqliteTable("budgets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  yearMonth: text("year_month").notNull().unique(),
  totalCents: integer("total_cents").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const categoryBudgets = sqliteTable("category_budgets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  budgetId: integer("budget_id").notNull(),
  category: text("category").notNull(),
  limitCents: integer("limit_cents").notNull(),
});

export const transactions = sqliteTable("transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["income", "expense"] }).notNull(),
  amountCents: integer("amount_cents").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  date: text("date").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Investments the user registers manually to track what they applied and
// what it is worth now. Pure organization: no broker sync, no advice.
export const investments = sqliteTable("investments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  investedCents: integer("invested_cents").notNull(),
  currentCents: integer("current_cents").notNull(),
  startDate: text("start_date"), // "YYYY-MM-DD" or null
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Assisted budget plans Miku generates for a target month from a base
// month's real numbers. One saved plan per target month (regenerating
// replaces it). categories/adjustments are JSON text.
export const plans = sqliteTable("plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  targetYearMonth: text("target_year_month").notNull().unique(),
  baseYearMonth: text("base_year_month").notNull(),
  headline: text("headline").notNull(),
  suggestedTotalCents: integer("suggested_total_cents").notNull(),
  savingsGoalCents: integer("savings_goal_cents").notNull(),
  categories: text("categories").notNull(), // JSON [{category, limitCents, note}]
  adjustments: text("adjustments").notNull(), // JSON array of strings
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Miku's latest written analysis per month, generated on demand from the
// month's real numbers.
export const insights = sqliteTable("insights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  yearMonth: text("year_month").notNull(),
  headline: text("headline").notNull(),
  observations: text("observations").notNull(), // JSON array of strings
  tip: text("tip").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
