-- Undoes 002_prompts_and_phone_limits.up.sql, in reverse order. Deletes every
-- prompt and every room's phone limit.
DROP INDEX words_by_phone;
DROP TABLE words;
ALTER TABLE rooms DROP COLUMN phone_word_limit;
