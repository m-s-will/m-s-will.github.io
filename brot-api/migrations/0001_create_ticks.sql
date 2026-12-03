CREATE TABLE IF NOT EXISTS ticks (
  id         TEXT PRIMARY KEY,               -- bread id from _data/brot.yml
  tried_on   TEXT NOT NULL DEFAULT '',       -- YYYY-MM-DD, or '' if unknown
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
