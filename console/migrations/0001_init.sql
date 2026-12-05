-- The OnAir console's own database (Calibrex's account, not a customer's).

-- Calibrex staff who use the console. role: owner (adds staff) or operator.
CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'operator',
  created_at TEXT NOT NULL, last_login TEXT
);
-- Sign-in sessions: the SHA-256 of the cookie's token, never the token.
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, staff_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (email TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS login_attempts_email ON login_attempts (email, at);

-- Customers. status: setup, live, suspended or closed. settings: JSON (console/lib/checklist.js SETTINGS).
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, contact_name TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'setup', settings TEXT NOT NULL DEFAULT '{}', notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
-- Every saved version of a customer's site configuration; the newest is the current one.
CREATE TABLE IF NOT EXISTS site_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id TEXT NOT NULL, config TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS site_versions_customer ON site_versions (customer_id, id);
-- The customer's own pictures (logo, icon, badge, promo), small enough to keep here.
CREATE TABLE IF NOT EXISTS uploads (
  customer_id TEXT NOT NULL, slot TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, sha256 TEXT NOT NULL,
  width INTEGER, height INTEGER, updated_at TEXT NOT NULL, PRIMARY KEY (customer_id, slot)
);
-- Encrypted secrets (console/lib/vault.js): the Cloudflare token ("__cloudflare") and API keys.
CREATE TABLE IF NOT EXISTS secrets (
  customer_id TEXT NOT NULL, name TEXT NOT NULL, enc TEXT NOT NULL, iv TEXT NOT NULL, hint TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL, PRIMARY KEY (customer_id, name)
);
-- The customer's Cloudflare account and the last Connect checks.
CREATE TABLE IF NOT EXISTS connections (
  customer_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, checks TEXT NOT NULL DEFAULT '[]', checks_ok INTEGER NOT NULL DEFAULT 0,
  subdomain TEXT NOT NULL DEFAULT '', verified_at TEXT
);
-- Everything staff do, and every use of a customer's token.
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, staff_id TEXT NOT NULL DEFAULT '', customer_id TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS audit_customer ON audit (customer_id, id);

-- Core releases the console can build from (Phase 4): the files are in the RELEASES bucket.
CREATE TABLE IF NOT EXISTS releases (version TEXT PRIMARY KEY, notes TEXT NOT NULL DEFAULT '', manifest TEXT NOT NULL, created_at TEXT NOT NULL);
-- Builds into customers' accounts. kind: deploy, rollback, suspend, resume. status: running, done, failed.
CREATE TABLE IF NOT EXISTS deploys (
  id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id TEXT NOT NULL, release TEXT NOT NULL DEFAULT '', site_version INTEGER,
  kind TEXT NOT NULL, status TEXT NOT NULL, log TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '',
  staff_id TEXT NOT NULL DEFAULT '', started_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS deploys_customer ON deploys (customer_id, id);
-- The last health check of each live app.
CREATE TABLE IF NOT EXISTS health (customer_id TEXT PRIMARY KEY, checked_at TEXT NOT NULL, ok INTEGER NOT NULL, status INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0, detail TEXT NOT NULL DEFAULT '');
