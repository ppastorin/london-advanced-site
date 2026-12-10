CREATE TABLE billing_checkout_lock (
  member_id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE billing_newsletter_preference (
  member_id TEXT PRIMARY KEY NOT NULL,
  opted_in INTEGER NOT NULL CHECK (opted_in IN (0, 1)),
  updated_at INTEGER NOT NULL
);
