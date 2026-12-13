-- Giveaways, events and the streaming leaderboard.
-- (The website also creates these automatically the first time it runs.)
CREATE TABLE IF NOT EXISTS giveaways (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  prize        TEXT NOT NULL,
  description  TEXT DEFAULT '',
  ends_at      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open',
  winner_id    TEXT,
  winner_name  TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS giveaway_entries (
  giveaway_id  INTEGER NOT NULL,
  discord_id   TEXT NOT NULL,
  name         TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (giveaway_id, discord_id)
);

CREATE TABLE IF NOT EXISTS events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  description  TEXT DEFAULT '',
  game         TEXT DEFAULT '',
  host         TEXT DEFAULT '',
  link         TEXT DEFAULT '',
  starts_at    TEXT NOT NULL,
  ends_at      TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS live_minutes (
  discord_id   TEXT NOT NULL,
  week_start   TEXT NOT NULL,
  minutes      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (discord_id, week_start)
);
