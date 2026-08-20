-- A deleted draft leaves a tombstone instead of vanishing, so the delete reaches every
-- device instead of being undone by whichever one still had the draft in memory.
ALTER TABLE drafts ADD COLUMN deleted_at INTEGER;

CREATE TABLE shares (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  draft_id TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER,
  views INTEGER NOT NULL DEFAULT 0,
  last_viewed_at INTEGER
);

CREATE INDEX shares_user ON shares(user_id);
CREATE INDEX shares_user_draft ON shares(user_id, draft_id);
