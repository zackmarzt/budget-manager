CREATE TABLE investments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  invested_cents INTEGER NOT NULL,
  current_cents INTEGER NOT NULL,
  start_date TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_year_month TEXT NOT NULL UNIQUE,
  base_year_month TEXT NOT NULL,
  headline TEXT NOT NULL,
  suggested_total_cents INTEGER NOT NULL,
  savings_goal_cents INTEGER NOT NULL,
  categories TEXT NOT NULL,
  adjustments TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
