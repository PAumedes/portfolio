-- The data model in docs/ARCHITECTURE.md. Never edit this file once merged; add a new one.

CREATE TABLE series (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title_es TEXT NOT NULL CHECK (title_es <> ''),
  title_en TEXT NOT NULL CHECK (title_en <> ''),
  category TEXT NOT NULL CHECK (category IN ('beauty', 'test', 'editorial')),
  publication TEXT,
  -- Colour stops as JSON, validated by src/domain/paper.ts. Never CSS.
  paper TEXT NOT NULL CHECK (json_valid(paper)),
  ink TEXT NOT NULL CHECK (ink GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'),
  layout TEXT NOT NULL CHECK (layout IN ('cover', 'single', 'pair', 'framed')),
  home_position INTEGER CHECK (home_position >= 0),
  -- Not unique: reordering renumbers rows one at a time.
  position INTEGER NOT NULL CHECK (position >= 0),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX series_by_position ON series (published, position);
CREATE INDEX series_in_rack ON series (home_position) WHERE home_position IS NOT NULL;

CREATE TABLE photo (
  id INTEGER PRIMARY KEY,
  series_id INTEGER NOT NULL REFERENCES series (id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE CHECK (storage_key <> ''),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  alt_es TEXT NOT NULL,
  alt_en TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  starts_developed INTEGER NOT NULL DEFAULT 0 CHECK (starts_developed IN (0, 1)),
  title_es TEXT,
  title_en TEXT,
  paper TEXT CHECK (json_valid(paper)),
  ink TEXT CHECK (ink GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'),
  -- The point that stays visible when the photo is cropped, in percent.
  focus_x INTEGER NOT NULL DEFAULT 50 CHECK (focus_x BETWEEN 0 AND 100),
  focus_y INTEGER NOT NULL DEFAULT 50 CHECK (focus_y BETWEEN 0 AND 100),
  -- Order among the photos that open the series on the home page; apart from position.
  home_position INTEGER CHECK (home_position >= 0),
  CHECK ((title_es IS NULL) = (title_en IS NULL))
) STRICT;

CREATE INDEX photo_by_series ON photo (series_id, position);
CREATE UNIQUE INDEX photo_home_position ON photo (series_id, home_position)
  WHERE home_position IS NOT NULL;

CREATE TABLE person (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL CHECK (name <> ''),
  slug TEXT NOT NULL UNIQUE,
  url TEXT
) STRICT;

CREATE TABLE credit (
  series_id INTEGER NOT NULL REFERENCES series (id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES person (id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('model', 'agency', 'makeup', 'hair', 'styling', 'retouch')),
  position INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (series_id, person_id, role)
) STRICT;

CREATE INDEX credit_by_person ON credit (person_id);

CREATE TABLE setting (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
