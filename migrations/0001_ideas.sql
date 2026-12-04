-- The ideas board. Times are Unix milliseconds; event_date is YYYY-MM-DD.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  -- NULL until the member picks a display name on first sign-in.
  name TEXT,
  email TEXT UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  github_id INTEGER UNIQUE,
  github_login TEXT,
  notify INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- created_at and ip_hash exist for the hourly sign-in email limits.
CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL,
  ip_hash TEXT NOT NULL
);
CREATE INDEX login_tokens_email ON login_tokens (email, created_at);
CREATE INDEX login_tokens_ip ON login_tokens (ip_hash, created_at);

-- user_id goes NULL when the author deletes their account ("Deleted member").
CREATE TABLE ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  event_date TEXT,
  event_url TEXT,
  recap_url TEXT,
  official_reply TEXT NOT NULL DEFAULT '',
  replied_at INTEGER,
  hidden INTEGER NOT NULL DEFAULT 0,
  merged_into INTEGER REFERENCES ideas (id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX ideas_user ON ideas (user_id, created_at);

CREATE TABLE votes (
  idea_id INTEGER NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  PRIMARY KEY (idea_id, user_id)
);
CREATE INDEX votes_user ON votes (user_id);

CREATE TABLE help_offers (
  idea_id INTEGER NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (idea_id, user_id, kind)
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idea_id INTEGER NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX comments_idea ON comments (idea_id, created_at);
CREATE INDEX comments_user ON comments (user_id, created_at);

CREATE TABLE feedback (
  idea_id INTEGER NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (idea_id, user_id)
);
