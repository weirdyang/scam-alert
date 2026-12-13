-- Impostor Watch schema. Status ("being impersonated" etc.) is computed at query time, never stored.

CREATE TABLE org (
  id               INTEGER PRIMARY KEY,
  slug             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  short_name       TEXT NOT NULL,
  sector           TEXT NOT NULL CHECK (sector IN ('bank','government','foreign_government','delivery','telco','retail','fintech','healthcare','other')),
  official_contact TEXT,            -- curated by hand from the org's own site; NULL until verified
  official_url     TEXT
);

CREATE TABLE org_alias (
  org_id INTEGER NOT NULL REFERENCES org(id) ON DELETE CASCADE,
  alias  TEXT NOT NULL,             -- stored lower-case
  lang   TEXT NOT NULL DEFAULT 'en',
  PRIMARY KEY (org_id, alias)
);
CREATE INDEX org_alias_alias ON org_alias(alias);

CREATE TABLE scam_pattern (
  id    INTEGER PRIMARY KEY,
  slug  TEXT NOT NULL UNIQUE,
  name  TEXT NOT NULL,
  ask   TEXT NOT NULL,              -- phrased as what the scammer asks you to do
  sort  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE pattern_step (
  pattern_id INTEGER NOT NULL REFERENCES scam_pattern(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_ask     INTEGER NOT NULL DEFAULT 0,  -- 1 = the step where money/data is requested (shown red)
  PRIMARY KEY (pattern_id, position)
);

CREATE TABLE pattern_flag (
  pattern_id INTEGER NOT NULL REFERENCES scam_pattern(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  text       TEXT NOT NULL,
  PRIMARY KEY (pattern_id, position)
);

CREATE TABLE source (
  id             INTEGER PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  list_url       TEXT NOT NULL,
  parser         TEXT NOT NULL,       -- key into src/ingest/parsers.ts
  enabled        INTEGER NOT NULL DEFAULT 1,
  robots_ok      INTEGER,             -- NULL = not checked yet
  last_polled_at TEXT,
  last_ok_at     TEXT,
  last_error     TEXT,
  etag           TEXT,                -- for conditional requests on the list page
  last_modified  TEXT,
  robots_txt     TEXT,                -- cached robots.txt for the list page's origin
  robots_fetched_at TEXT
);

CREATE TABLE alert (
  id           INTEGER PRIMARY KEY,
  source_id    INTEGER NOT NULL REFERENCES source(id),
  pattern_id   INTEGER REFERENCES scam_pattern(id),
  source_url   TEXT NOT NULL,
  source_title TEXT,                  -- kept for the reviewer only; never rendered publicly
  published_at TEXT NOT NULL,         -- YYYY-MM-DD, date of the advisory
  channel      TEXT CHECK (channel IN ('call','sms','imessage','whatsapp','message','email','ad','chat_group','other')),
  summary      TEXT,                  -- written fresh by the reviewer; never copied text
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','rejected')),
  raw_hash     TEXT NOT NULL UNIQUE,  -- dedupe across sources and polls
  raw_text     TEXT,                  -- stripped advisory text, reviewer-only; cleared after 30 days
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at  TEXT
);
CREATE INDEX alert_status_date ON alert(status, published_at DESC);
CREATE INDEX alert_pattern ON alert(pattern_id);

CREATE TABLE alert_org (
  alert_id INTEGER NOT NULL REFERENCES alert(id) ON DELETE CASCADE,
  org_id   INTEGER NOT NULL REFERENCES org(id),
  role     TEXT NOT NULL DEFAULT 'sole' CHECK (role IN ('sole','first_contact','handoff')),
  PRIMARY KEY (alert_id, org_id)
);
CREATE INDEX alert_org_org ON alert_org(org_id);
