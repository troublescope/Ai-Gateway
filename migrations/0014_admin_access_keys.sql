CREATE TABLE IF NOT EXISTS access_keys (
  key_id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  label TEXT NOT NULL,
  group_name TEXT NOT NULL,
  allow_all INTEGER NOT NULL DEFAULT 0,
  models TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_access_keys_secret_hash
  ON access_keys (secret_hash);
