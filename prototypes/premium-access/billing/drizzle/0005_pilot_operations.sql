CREATE TABLE billing_checkout_history (
  member_id TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('pass', 'annual')),
  attempt_id TEXT PRIMARY KEY NOT NULL,
  started_at INTEGER NOT NULL,
  session_id TEXT UNIQUE NOT NULL
);
--> statement-breakpoint
CREATE INDEX billing_checkout_history_member ON billing_checkout_history (member_id, started_at);
--> statement-breakpoint
CREATE TABLE billing_pilot_community (
  member_id TEXT PRIMARY KEY NOT NULL,
  profile_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'removed')),
  updated_at INTEGER NOT NULL
);
