-- Error reports from the public "Report an error" form. Shown to the reviewer in /admin.
CREATE TABLE report (
  id         INTEGER PRIMARY KEY,
  page       TEXT,                    -- site path the report is about, e.g. /o/mas
  message    TEXT NOT NULL,
  contact    TEXT,                    -- optional, only if the reporter wants a reply
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX report_open ON report(resolved, created_at DESC);
