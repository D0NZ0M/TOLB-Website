-- TOLB creators database
CREATE TABLE IF NOT EXISTS creators (
  discord_id      TEXT PRIMARY KEY,
  slug            TEXT UNIQUE NOT NULL,
  display_name    TEXT NOT NULL,
  discord_avatar  TEXT,
  avatar_url      TEXT,
  bio             TEXT DEFAULT '',
  main_games      TEXT DEFAULT '',
  twitch          TEXT DEFAULT '',
  youtube         TEXT DEFAULT '',
  kick            TEXT DEFAULT '',
  featured_video  TEXT DEFAULT '',
  community       TEXT DEFAULT 'TOLB',
  socials         TEXT DEFAULT '[]',
  schedule        TEXT DEFAULT '[]',
  timezone        TEXT DEFAULT 'America/New_York',
  has_role        INTEGER NOT NULL DEFAULT 0,
  hidden          INTEGER NOT NULL DEFAULT 0,
  is_live         INTEGER NOT NULL DEFAULT 0,
  live_title      TEXT,
  live_game       TEXT,
  live_viewers    INTEGER,
  live_thumbnail  TEXT,
  live_started_at TEXT,
  live_checked_at TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  discord_id  TEXT NOT NULL,
  expires_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS kv (
  k TEXT PRIMARY KEY,
  v TEXT,
  expires_at INTEGER
);
