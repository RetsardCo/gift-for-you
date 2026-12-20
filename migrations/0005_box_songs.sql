-- 0005_box_songs.sql
-- Adds optional attached song metadata (permanent track ID + display info,
-- resolved on-demand for fresh 30-second audio previews) to Tree Room gifts
-- and Secret Box contributions.

ALTER TABLE room_gifts ADD COLUMN song_json TEXT;
ALTER TABLE inbox_contributions ADD COLUMN song_json TEXT;
