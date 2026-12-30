-- The photo upright screens show in place of a horizontal first one: one of a series at most.
-- Only added to, as the code running while a deploy applies this goes on without it.
ALTER TABLE photo ADD COLUMN on_phone INTEGER NOT NULL DEFAULT 0 CHECK (on_phone IN (0, 1));
CREATE UNIQUE INDEX photo_on_phone ON photo (series_id) WHERE on_phone = 1;
