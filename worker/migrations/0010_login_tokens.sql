-- Magic-link sign-in. Only the SHA-256 of the token is stored: the row is enough to spend the
-- link, so a dump of this table must not hand anyone a working one.
--
-- `used_at` rather than DELETE-on-spend, because the single UPDATE that stamps it is what makes
-- the link single-use — two callbacks racing the same token both try to move NULL to a number
-- and only one can win.
CREATE TABLE login_tokens (
  hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

-- Read on every send, to sweep dead rows and to find whether this address already has a live
-- link waiting — the cooldown that stops the form being used to mail-bomb someone.
CREATE INDEX login_tokens_email ON login_tokens(email, created_at);
