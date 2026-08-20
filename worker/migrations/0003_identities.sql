-- Identity moves out of `users` into its own table so one account can be reached by more than
-- one provider. `users.google_subject` was NOT NULL UNIQUE, and SQLite refuses to drop an indexed
-- column, so the table has to be rebuilt.
--
-- The rebuild copies every child table out first: D1 enforces foreign keys, and DROP TABLE users
-- performs an implicit DELETE that fires ON DELETE CASCADE and empties drafts, sessions, shares
-- and library_state. `PRAGMA defer_foreign_keys` does not prevent that, and D1 rejects
-- `PRAGMA foreign_keys = OFF`, so backup-and-restore is the only safe order.

CREATE TABLE identities_seed AS
  SELECT google_subject AS subject, id AS user_id, created_at FROM users;

CREATE TABLE drafts_backup AS SELECT * FROM drafts;
CREATE TABLE sessions_backup AS SELECT * FROM sessions;
CREATE TABLE shares_backup AS SELECT * FROM shares;
CREATE TABLE library_state_backup AS SELECT * FROM library_state;

CREATE TABLE users_next (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  picture TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

INSERT INTO users_next (id, email, name, picture, created_at, updated_at)
  SELECT id, lower(email), name, picture, created_at, updated_at FROM users;

DROP TABLE users;
ALTER TABLE users_next RENAME TO users;

INSERT INTO drafts SELECT * FROM drafts_backup;
INSERT INTO sessions SELECT * FROM sessions_backup;
INSERT INTO shares SELECT * FROM shares_backup;
INSERT INTO library_state SELECT * FROM library_state_backup;

DROP TABLE drafts_backup;
DROP TABLE sessions_backup;
DROP TABLE shares_backup;
DROP TABLE library_state_backup;

-- Linking a second provider to an existing account keys off the email, so two accounts must
-- never share one. Emails are lowercased on the way in for the same reason.
CREATE UNIQUE INDEX users_email ON users(email);

CREATE TABLE identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
);

CREATE INDEX identities_user ON identities(user_id);

INSERT INTO identities (provider, subject, user_id, created_at)
  SELECT 'google', subject, user_id, created_at FROM identities_seed;

DROP TABLE identities_seed;
