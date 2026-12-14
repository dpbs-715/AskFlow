CREATE TABLE participants (
  flow_id TEXT NOT NULL REFERENCES flows(id),
  id TEXT NOT NULL,
  nickname TEXT,
  credential_hash TEXT,
  PRIMARY KEY (flow_id, id),
  UNIQUE (flow_id, credential_hash),
  CHECK (
    (id = 'legacy' AND nickname IS NULL AND credential_hash IS NULL) OR
    (id <> 'legacy' AND nickname IS NOT NULL AND credential_hash IS NOT NULL)
  )
) STRICT;

-- A display name on an old shared edit is not evidence of ownership. Keep the
-- entire history under an unclaimable author, including each original byline.
INSERT INTO participants (flow_id, id)
SELECT DISTINCT flow_id, 'legacy' FROM answer_revisions;

ALTER TABLE answer_revisions RENAME TO shared_revisions;
CREATE TABLE answer_revisions (
  flow_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL CHECK (question_revision > 0),
  revision INTEGER NOT NULL CHECK (revision > 0),
  operation TEXT NOT NULL CHECK (operation IN ('answer', 'discuss', 'resolve')),
  status TEXT NOT NULL CHECK (status IN ('answered', 'discussing', 'confirmed')),
  answer TEXT CHECK (answer IS NULL OR json_valid(answer)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (flow_id, question_id, participant_id, revision),
  FOREIGN KEY (flow_id, participant_id) REFERENCES participants(flow_id, id),
  CHECK (answer IS NOT NULL OR status = 'discussing')
) STRICT;

INSERT INTO answer_revisions (
  flow_id, participant_id, question_id, question_revision, revision,
  operation, status, answer, updated_by, updated_at
)
SELECT flow_id, 'legacy', question_id, question_revision, revision,
       operation, status, answer, updated_by, updated_at
FROM shared_revisions;
DROP TABLE shared_revisions;

PRAGMA user_version = 2;
