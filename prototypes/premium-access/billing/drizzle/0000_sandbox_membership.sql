CREATE TABLE billing_checkout (
  member_id TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('pass', 'annual')),
  attempt_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  session_id TEXT UNIQUE,
  PRIMARY KEY (member_id, plan)
);
--> statement-breakpoint
CREATE TABLE billing_override (
  member_id TEXT PRIMARY KEY NOT NULL,
  access TEXT NOT NULL CHECK (access IN ('free', 'premium')),
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE billing_override_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL,
  action TEXT NOT NULL,
  expires_at INTEGER,
  changed_at INTEGER NOT NULL
);
