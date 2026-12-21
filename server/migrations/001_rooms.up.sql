-- 2026-12-21, SB-44: rooms.
-- `IF NOT EXISTS` because files made before migrations existed already have
-- this table, while their user_version is still 0.
CREATE TABLE IF NOT EXISTS rooms (
  code       TEXT PRIMARY KEY,
  word_limit INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  host_token TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
