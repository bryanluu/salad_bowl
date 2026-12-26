-- Undoes 003_game_reports.up.sql, in reverse order. Deletes every report.
DROP INDEX game_reports_by_created;
DROP TABLE game_reports;
