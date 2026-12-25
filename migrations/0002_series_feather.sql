-- How much of a single photo's width fades into the paper at each side, in percent.
ALTER TABLE series
  ADD COLUMN feather INTEGER NOT NULL DEFAULT 8 CHECK (feather BETWEEN 0 AND 30);
