-- 2026-12-21, SB-46: prompts sent from phones, and an optional limit per phone.
-- phone_word_limit is NULL when a phone may send any number of prompts, up to
-- the room's word_limit.
ALTER TABLE rooms ADD COLUMN phone_word_limit INTEGER;

-- `normalized` is the prompt ignoring case and spacing, so the UNIQUE rule
-- refuses "Ice cream" when the room already has "ice-cream".
CREATE TABLE words (
  room_code  TEXT NOT NULL REFERENCES rooms (code),
  phone_id   TEXT NOT NULL,
  word       TEXT NOT NULL,
  normalized TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (room_code, normalized)
) STRICT;

CREATE INDEX words_by_phone ON words (room_code, phone_id);
