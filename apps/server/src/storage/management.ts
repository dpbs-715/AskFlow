import type { DatabaseSync } from 'node:sqlite'
import {
  answerSchemaFor,
  appendResultSchema,
  decisionResultSchema,
  flowDefinitionSchema,
  flowListSchema,
  stateResultSchema,
  type AppendInput,
  type ConfirmInput,
} from '@askflow/contracts'
import { initialQuestionRevision } from '../answers.ts'
import { FlowFailure, invalid } from '../failure.ts'
import { transaction } from './database.ts'
import {
  currentDecisions,
  findFlow,
  findQuestion,
  lastDecision,
  personalAnswer,
} from './records.ts'
import { once } from './requests.ts'

export function listFlows(db: DatabaseSync) {
  return flowListSchema.parse(
    db
      .prepare(
        `SELECT id AS flowId, json_extract(definition, '$.title') AS title,
    status, definition_revision AS definitionRevision, created_at AS createdAt
    FROM flows ORDER BY created_at DESC, id`,
      )
      .all(),
  )
}

export function appendQuestions(db: DatabaseSync, flowId: string, input: AppendInput, key: string) {
  return transaction(db, 'write', () =>
    once(db, JSON.stringify(['append', flowId]), key, input, appendResultSchema, () => {
      const { definition, definitionRevision, status, title } = findFlow(db, { flowId })
      if (status !== 'open') throw new FlowFailure(409, { code: 'closed' })
      if (definitionRevision !== input.expectedDefinitionRevision)
        throw new FlowFailure(409, { code: 'definition_conflict' })
      const target = definition.sections.find((section) => section.id === input.sectionId)
      if (target) {
        if (input.sectionTitle && target.title !== input.sectionTitle)
          return invalid('sectionTitle')
        target.questions.push(...input.questions)
      } else {
        if (!input.sectionTitle) return invalid('sectionTitle')
        definition.sections.push({
          id: input.sectionId,
          title: input.sectionTitle,
          questions: input.questions,
        })
      }
      const valid = flowDefinitionSchema.safeParse(definition)
      if (!valid.success) return invalid(...valid.error.issues.map((issue) => issue.path.join('.')))
      db.prepare(
        'UPDATE flows SET definition = ?, definition_revision = definition_revision + 1 WHERE id = ?',
      ).run(JSON.stringify(valid.data), flowId)
      return {
        flowId,
        title,
        status,
        definitionRevision: definitionRevision + 1,
        added: input.questions.map((q) => q.id),
      }
    }),
  )
}

interface QuestionCommand {
  flowId: string
  questionId: string
  key: string
  input: ConfirmInput | { expectedDecisionRevision: number }
}

export function decideQuestion(
  db: DatabaseSync,
  { flowId, questionId, key, input }: QuestionCommand,
) {
  const source = 'participantId' in input ? input : null
  const operation = source ? 'confirm' : 'reopen'
  const scope = JSON.stringify(['decision', flowId, questionId, operation])
  return transaction(db, 'write', () =>
    once(db, scope, key, input, decisionResultSchema, () => {
      const flow = findFlow(db, { flowId })
      const question = findQuestion(flow.definition, questionId)
      if (flow.status !== 'open') throw new FlowFailure(409, { code: 'closed' })
      const current = lastDecision(db, flowId, questionId)
      if (current.revision !== input.expectedDecisionRevision)
        throw new FlowFailure(409, { code: 'decision_conflict' })
      if (source) {
        if (current.confirmed) throw new FlowFailure(409, { code: 'confirmed' })
        const reply = personalAnswer(db, flowId, questionId, source.participantId)
        if (!reply) throw new FlowFailure(409, { code: 'not_answered' })
        if (
          reply.revision !== source.expectedRevision ||
          reply.questionRevision !== source.expectedQuestionRevision ||
          reply.questionRevision !== initialQuestionRevision
        )
          throw new FlowFailure(409, { code: 'revision_conflict' })
        if (
          reply.status !== 'answered' ||
          !answerSchemaFor(question).safeParse(reply.answer).success
        ) {
          throw new FlowFailure(409, { code: 'not_answered' })
        }
      } else if (!current.confirmed) throw new FlowFailure(409, { code: 'not_confirmed' })
      const decisionRevision = current.revision + 1
      db.prepare(
        `INSERT INTO question_decisions
      (flow_id, question_id, decision_revision, operation, participant_id, answer_revision, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        flowId,
        questionId,
        decisionRevision,
        operation,
        source?.participantId ?? null,
        source?.expectedRevision ?? null,
        new Date().toISOString(),
      )
      return { questionId, decisionRevision, confirmed: !!source }
    }),
  )
}

type StateChange = { action: 'close'; allowPending: boolean } | { action: 'reopen' }

export function changeFlowState(db: DatabaseSync, flowId: string, input: StateChange, key: string) {
  return transaction(db, 'write', () =>
    once(db, JSON.stringify([input.action, flowId]), key, input, stateResultSchema, () => {
      const flow = findFlow(db, { flowId })
      const status = input.action === 'close' ? ('closed' as const) : ('open' as const)
      if (status === flow.status)
        throw new FlowFailure(409, { code: status === 'closed' ? 'closed' : 'already_open' })
      const confirmed = new Set(
        currentDecisions(db, flowId)
          .filter((record) => record.confirmation)
          .map((record) => record.questionId),
      )
      const pendingRequired = flow.definition.sections.flatMap((section) =>
        section.questions
          .filter((question) => question.required && !confirmed.has(question.id))
          .map((question) => question.id),
      )
      if (input.action === 'close' && !input.allowPending && pendingRequired.length) {
        throw new FlowFailure(409, { code: 'required_pending', fields: pendingRequired })
      }
      db.prepare('UPDATE flows SET status = ? WHERE id = ?').run(status, flowId)
      return {
        flowId,
        status,
        title: flow.title,
        definitionRevision: flow.definitionRevision,
        pendingRequired,
      }
    }),
  )
}
