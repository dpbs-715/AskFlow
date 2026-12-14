import { randomBytes, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  publicationSchema,
  snapshotSchema,
  type FlowDefinition,
  type PublicFlow,
  type OtherAnswer,
  type AnswerWrite,
  type Operation,
  type Snapshot,
} from '@askflow/contracts'
import { nextAnswer, unanswered } from '../answers.ts'
import { FlowFailure } from '../failure.ts'
import { transaction } from './database.ts'
import { participantFor } from './participants.ts'
import { once } from './requests.ts'
import {
  currentAnswers,
  currentDecisions,
  findFlow,
  findQuestion,
  lastDecision,
  personalAnswer,
  readSnapshot,
} from './records.ts'

export function publishFlow(
  db: DatabaseSync,
  endpoint: string,
  definition: FlowDefinition,
  key: string,
) {
  return transaction(db, 'write', () =>
    once(db, 'publish', key, definition, publicationSchema, () => {
      const flowId = randomUUID()
      const shareId = randomBytes(24).toString('base64url')
      const definitionRevision = 1
      db.prepare(
        `INSERT INTO flows (id, share_id, status, definition_revision, definition, created_at)
                VALUES (?, ?, 'open', ?, ?, ?)`,
      ).run(
        flowId,
        shareId,
        definitionRevision,
        JSON.stringify(definition),
        new Date().toISOString(),
      )
      return { flowId, definitionRevision, shareUrl: new URL(shareId, endpoint).href }
    }),
  )
}

export function readFlow(db: DatabaseSync, shareId: string, credential?: string): PublicFlow {
  return transaction(db, 'read', () => {
    const { flowId, status, definition } = findFlow(db, { shareId })
    const participant = participantFor(db, flowId, credential)
    const mine = new Map<string, Snapshot>()
    const otherAnswers: OtherAnswer[] = []
    for (const row of currentAnswers(db, flowId)) {
      const snapshot = readSnapshot(row)
      if (participant?.id === row.participant_id) mine.set(snapshot.questionId, snapshot)
      else otherAnswers.push({ ...snapshot, legacy: row.participant_id === 'legacy' })
    }
    const answers = definition.sections.flatMap((section) =>
      section.questions.map((q) => mine.get(q.id) ?? unanswered(q.id)),
    )
    const confirmations = currentDecisions(db, flowId).flatMap(({ confirmation }) =>
      confirmation ? [confirmation] : [],
    )
    return { definition, status, participant, answers, otherAnswers, confirmations }
  })
}

export interface WriteCommand {
  shareId: string
  questionId: string
  operation: Operation
  key: string
  credential?: string
  input: AnswerWrite
}

export function saveAnswer(db: DatabaseSync, command: WriteCommand) {
  const { shareId, questionId, operation, key, input } = command
  return transaction(db, 'write', () => {
    const { flowId, status, definition } = findFlow(db, { shareId })
    const participant = participantFor(db, flowId, command.credential)
    if (!participant || participant.id !== input.expectedParticipantId) {
      throw new FlowFailure(403, { code: 'participant_required' })
    }
    const question = findQuestion(definition, questionId)
    if (status !== 'open') throw new FlowFailure(409, { code: 'closed' })
    if (lastDecision(db, flowId, questionId).confirmed)
      throw new FlowFailure(409, { code: 'confirmed' })
    const scope = JSON.stringify([flowId, participant.id, questionId, operation])
    return once(db, scope, key, input, snapshotSchema, () => {
      const current =
        personalAnswer(db, flowId, questionId, participant.id) ?? unanswered(questionId)
      const next = nextAnswer(question, current, operation, input, participant.nickname)
      db.prepare(
        `INSERT INTO answer_revisions
        (flow_id, participant_id, question_id, question_revision, revision, operation, status, answer, updated_by, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        flowId,
        participant.id,
        questionId,
        next.questionRevision,
        next.revision,
        operation,
        next.status,
        next.answer ? JSON.stringify(next.answer) : null,
        next.updatedBy,
        next.updatedAt,
      )
      return next
    })
  })
}
