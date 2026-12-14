CREATE TABLE flows (
  id TEXT PRIMARY KEY,
  share_id TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  definition_revision INTEGER NOT NULL CHECK (definition_revision > 0),
  definition TEXT NOT NULL CHECK (json_valid(definition)),
  created_at TEXT NOT NULL
) STRICT;

-- The highest revision is the current answer. One insert updates the view and preserves history.
CREATE TABLE answer_revisions (
  flow_id TEXT NOT NULL REFERENCES flows(id),
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL CHECK (question_revision > 0),
  revision INTEGER NOT NULL CHECK (revision > 0),
  operation TEXT NOT NULL CHECK (operation IN ('answer', 'discuss', 'resolve')),
  status TEXT NOT NULL CHECK (status IN ('answered', 'discussing', 'confirmed')),
  answer TEXT CHECK (answer IS NULL OR json_valid(answer)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (flow_id, question_id, revision),
  CHECK (answer IS NOT NULL OR status = 'discussing')
) STRICT;

CREATE TABLE accepted_requests (
  scope TEXT NOT NULL,
  request_key TEXT NOT NULL,
  digest TEXT NOT NULL,
  result TEXT NOT NULL CHECK (json_valid(result)),
  PRIMARY KEY (scope, request_key)
) STRICT;

PRAGMA user_version = 1;
