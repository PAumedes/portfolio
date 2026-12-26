-- A series changes when its photos, its credits or the people in them do: the sitemap says when.
CREATE TRIGGER photo_added AFTER INSERT ON photo
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.series_id;
END;

CREATE TRIGGER photo_changed AFTER UPDATE ON photo
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.series_id;
END;

CREATE TRIGGER photo_removed AFTER DELETE ON photo
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.series_id;
END;

CREATE TRIGGER credit_added AFTER INSERT ON credit
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.series_id;
END;

CREATE TRIGGER credit_removed AFTER DELETE ON credit
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.series_id;
END;

CREATE TRIGGER person_changed AFTER UPDATE ON person
BEGIN
  UPDATE series SET updated_at = CURRENT_TIMESTAMP
  WHERE id IN (SELECT series_id FROM credit WHERE person_id = NEW.id);
END;
