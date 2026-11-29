CREATE TABLE IF NOT EXISTS club_members (
  subject text PRIMARY KEY,
  deleting boolean NOT NULL DEFAULT false,
  agent_digest text UNIQUE
);
CREATE TABLE IF NOT EXISTS club_saves (
  subject text NOT NULL REFERENCES club_members(subject) ON DELETE CASCADE,
  clip_id text NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, clip_id)
);
CREATE INDEX IF NOT EXISTS club_saves_by_time ON club_saves(subject, saved_at DESC, clip_id);
