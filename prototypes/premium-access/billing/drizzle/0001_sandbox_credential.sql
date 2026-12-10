CREATE TABLE billing_sandbox_credential (
  member_id TEXT PRIMARY KEY NOT NULL,
  iv TEXT NOT NULL,
  ciphertext TEXT NOT NULL
);
