-- 0004_box_photos.sql
-- Adds optional Cloudflare R2-backed 3D Polaroid photo keepsake metadata
-- to Christmas Tree Room boxes and Secret Box contributions.

ALTER TABLE room_gifts ADD COLUMN photo_object_key TEXT;
ALTER TABLE room_gifts ADD COLUMN photo_mime_type TEXT;
ALTER TABLE room_gifts ADD COLUMN photo_frame_style TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE room_gifts ADD COLUMN photo_caption TEXT NOT NULL DEFAULT '';

ALTER TABLE inbox_contributions ADD COLUMN photo_frame_style TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE inbox_contributions ADD COLUMN photo_caption TEXT NOT NULL DEFAULT '';
