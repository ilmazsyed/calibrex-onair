-- Phase 4: a build runs as a series of small steps; the state between them is kept here.
ALTER TABLE deploys ADD COLUMN state TEXT NOT NULL DEFAULT '{}';
-- A step in progress holds the lock until this time (ms), so the page and the schedule never run one twice.
ALTER TABLE deploys ADD COLUMN lock_until INTEGER NOT NULL DEFAULT 0;
-- The next step waits until this time (ms): a new address can take a minute to answer.
ALTER TABLE deploys ADD COLUMN next_at INTEGER NOT NULL DEFAULT 0;
-- A release can be built from only once every file is uploaded.
ALTER TABLE releases ADD COLUMN published INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS deploys_running ON deploys (status, next_at);
