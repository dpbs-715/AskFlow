-- Each decision references an immutable contribution. Reopening adds an event;
-- neither action rewrites the response or the author's discussion status.
CREATE TABLE question_decisions (
  flow_id TEXT NOT NULL REFERENCES flows(id),
  question_id TEXT NOT NULL,
  decision_revision INTEGER NOT NULL CHECK (decision_revision > 0),
  operation TEXT NOT NULL CHECK (operation IN ('confirm', 'reopen')),
  participant_id TEXT,
  answer_revision INTEGER,
  created_at TEXT NOT NULL,
  PRIMARY KEY (flow_id, question_id, decision_revision),
  FOREIGN KEY (flow_id, question_id, participant_id, answer_revision)
    REFERENCES answer_revisions(flow_id, question_id, participant_id, revision),
  CHECK (
    (operation = 'confirm' AND participant_id IS NOT NULL AND answer_revision IS NOT NULL) OR
    (operation = 'reopen' AND participant_id IS NULL AND answer_revision IS NULL)
  )
) STRICT;

PRAGMA user_version = 3;
