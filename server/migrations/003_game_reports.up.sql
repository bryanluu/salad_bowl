-- 2026-12-26, SB-118: playtest reports. A tester's phone sends one for each
-- game it plays, and sends it again as the game goes on, replacing it.
-- `report` is the phone's JSON as it came, checked to be JSON; `build` is
-- copied out of it to group reports by version. `updates` counts how many
-- times a report was replaced, to cap it.
-- Reports never hold prompts or names: the app leaves them out.
CREATE TABLE game_reports (
  id         TEXT PRIMARY KEY,
  build      TEXT NOT NULL,
  report     TEXT NOT NULL CHECK (json_valid(report)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  updates    INTEGER NOT NULL DEFAULT 0
) STRICT;

-- For the daily cap and for listing reports by day.
CREATE INDEX game_reports_by_created ON game_reports (created_at);
