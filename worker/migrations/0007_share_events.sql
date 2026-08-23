-- One row per thing a reader did with a link. Deliberately anonymous: no IP, no user agent,
-- no fingerprint — a country and a referring host is as far as this goes.
CREATE TABLE share_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL REFERENCES shares(token) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  country TEXT,
  referrer TEXT
);

CREATE INDEX share_events_token ON share_events(token, at DESC);
