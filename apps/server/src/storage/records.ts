import type { DatabaseSync } from 'node:sqlite'
import {
  parseDefinition,
  snapshotSchema,
  type DefinitionResult,
  type FlowDefinition,
  type Snapshot,
} from '@askflow/contracts'
import { notFound } from '../failure.ts'

export function findFlow(
  db: DatabaseSync,
  lookup: { flowId: string } | { shareId: string },
): DefinitionResult {
  const byShare = 'shareId' in lookup
  const column = byShare ? 'share_id' : 'id'
  const row = db
    .prepare(`SELECT id, status, definition_revision, definition FROM flows WHERE ${column} = ?`)
    .get(byShare ? lookup.shareId : lookup.flowId)
  if (!row) return notFound()
  const definition = parseDefinition(String(row.definition))
  return {
    flowId: String(row.id),
    title: definition.title,
    status: row.status === 'open' ? 'open' : 'closed',
    definitionRevision: Number(row.definition_revision),
    definition,
  }
}

export function findQuestion(definition: FlowDefinition, questionId: string) {
  for (const section of definition.sections) {
    const question = section.questions.find((item) => item.id === questionId)
    if (question) return question
  }
  return notFound()
}

export function readSnapshot(row: Record<string, unknown>): Snapshot {
  return snapshotSchema.parse({
    questionId: row.question_id,
    questionRevision: row.question_revision,
    revision: row.revision,
    status: row.status,
    answer: row.answer === null ? null : JSON.parse(String(row.answer)),
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  })
}

export function currentAnswers(db: DatabaseSync, flowId: string) {
  return db
    .prepare(
      `
    SELECT r.* FROM answer_revisions r
    JOIN (
      SELECT flow_id, question_id, participant_id, max(revision) AS revision
      FROM answer_revisions WHERE flow_id = ? GROUP BY flow_id, question_id, participant_id
    ) USING (flow_id, question_id, participant_id, revision)
    ORDER BY updated_at DESC, participant_id`,
    )
    .all(flowId)
}

export function personalAnswer(
  db: DatabaseSync,
  flowId: string,
  questionId: string,
  participantId: string,
) {
  const row = db
    .prepare(
      `SELECT * FROM answer_revisions WHERE flow_id = ? AND question_id = ? AND participant_id = ?
           ORDER BY revision DESC LIMIT 1`,
    )
    .get(flowId, questionId, participantId)
  return row ? readSnapshot(row) : null
}

export function lastDecision(db: DatabaseSync, flowId: string, questionId: string) {
  const row = db
    .prepare(
      `SELECT decision_revision, operation FROM question_decisions
    WHERE flow_id = ? AND question_id = ? ORDER BY decision_revision DESC LIMIT 1`,
    )
    .get(flowId, questionId)
  return { revision: Number(row?.decision_revision ?? 0), confirmed: row?.operation === 'confirm' }
}

export function currentDecisions(db: DatabaseSync, flowId: string) {
  const rows = db
    .prepare(
      `
    SELECT d.question_id AS target, d.decision_revision, d.operation AS action, d.created_at, r.*
    FROM question_decisions d JOIN (
      SELECT flow_id, question_id, max(decision_revision) AS decision_revision
      FROM question_decisions WHERE flow_id = ? GROUP BY flow_id, question_id
    ) USING (flow_id, question_id, decision_revision)
    LEFT JOIN answer_revisions r ON r.flow_id = d.flow_id AND r.question_id = d.question_id
      AND r.participant_id = d.participant_id AND r.revision = d.answer_revision`,
    )
    .all(flowId)
  return rows.map((row) => ({
    questionId: String(row.target),
    decisionRevision: Number(row.decision_revision),
    confirmation:
      row.action === 'confirm'
        ? {
            decisionRevision: Number(row.decision_revision),
            confirmedAt: String(row.created_at),
            source: readSnapshot(row),
          }
        : null,
    participantId: row.participant_id === null ? null : String(row.participant_id),
  }))
}
