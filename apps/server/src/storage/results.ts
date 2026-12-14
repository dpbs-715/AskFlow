import type { DatabaseSync } from 'node:sqlite'
import {
  hasResponse,
  historySchema,
  type Question,
  type QuestionResult,
  type Reply,
  type ResultQuery,
  type Results,
  type Snapshot,
} from '@askflow/contracts'
import { initialQuestionRevision } from '../answers.ts'
import { transaction } from './database.ts'
import {
  currentAnswers,
  currentDecisions,
  findFlow,
  findQuestion,
  readSnapshot,
} from './records.ts'

function replyFor(question: Question, snapshot: Snapshot, participantId: string): Reply {
  const { answer } = snapshot
  const selectedLabels =
    question.type !== 'text' && answer && 'selectedOptionIds' in answer
      ? answer.selectedOptionIds.map(
          (id) => question.options.find((option) => option.id === id)?.label ?? id,
        )
      : []
  return { ...snapshot, participantId, selectedLabels }
}

// Compare complete answers including conditions. Multiselect order has no business meaning.
function hasDifferences(responses: Reply[]) {
  const distinct = new Set<string>()
  for (const { answer } of responses) {
    if (!hasResponse(answer)) continue
    const content =
      'selectedOptionIds' in answer
        ? answer.selectedOptionIds.toSorted()
        : 'customAnswer' in answer
          ? answer.customAnswer
          : answer.text
    distinct.add(JSON.stringify([content, answer.note ?? '']))
  }
  return distinct.size > 1
}

function resultStatus(confirmed: boolean, discussing: boolean, answered: boolean) {
  if (confirmed) return 'confirmed'
  if (discussing) return 'discussing'
  return answered ? 'answered' : 'unanswered'
}

export function results(db: DatabaseSync, flowId: string, scope: ResultQuery['scope']): Results {
  return transaction(db, 'read', () => {
    const { definition, ...info } = findFlow(db, { flowId })
    const replies = new Map<string, { snapshot: Snapshot; participantId: string }[]>()
    for (const row of currentAnswers(db, flowId)) {
      const snapshot = readSnapshot(row)
      const items = replies.get(snapshot.questionId) ?? []
      items.push({ snapshot, participantId: String(row.participant_id) })
      replies.set(snapshot.questionId, items)
    }
    const decisions = new Map(
      currentDecisions(db, flowId).map((record) => [record.questionId, record]),
    )
    const questions: QuestionResult[] = []
    const progress = {
      total: 0,
      answered: 0,
      discussing: 0,
      confirmed: 0,
      pending: 0,
      differences: 0,
    }
    for (const section of definition.sections) {
      for (const question of section.questions) {
        const responses = (replies.get(question.id) ?? []).map(({ snapshot, participantId }) =>
          replyFor(question, snapshot, participantId),
        )
        const decision = decisions.get(question.id)
        const confirmation =
          decision?.confirmation && decision.participantId
            ? {
                ...decision.confirmation,
                source: replyFor(question, decision.confirmation.source, decision.participantId),
              }
            : null
        const answered = responses.some((reply) => hasResponse(reply.answer))
        const discussing = responses.some((reply) => reply.status === 'discussing')
        const different = hasDifferences(responses)
        progress.total++
        if (answered) progress.answered++
        if (discussing) progress.discussing++
        if (different) progress.differences++
        if (confirmation) progress.confirmed++
        else progress.pending++
        if ((scope === 'confirmed' && !confirmation) || (scope === 'pending' && confirmation))
          continue
        questions.push({
          sectionId: section.id,
          sectionTitle: section.title,
          question,
          questionRevision: initialQuestionRevision,
          decisionRevision: decision?.decisionRevision ?? 0,
          status: resultStatus(!!confirmation, discussing, answered),
          hasDifferences: different,
          responses: scope === 'confirmed' ? [] : responses,
          confirmation,
        })
      }
    }
    return { ...info, description: definition.description, progress, questions }
  })
}

export function questionHistory(db: DatabaseSync, flowId: string, questionId: string) {
  return transaction(db, 'read', () => {
    const question = findQuestion(findFlow(db, { flowId }).definition, questionId)
    const answers = db
      .prepare(
        `SELECT * FROM answer_revisions WHERE flow_id = ? AND question_id = ?
      ORDER BY updated_at, participant_id, revision`,
      )
      .all(flowId, questionId)
      .map((row) => ({
        ...replyFor(question, readSnapshot(row), String(row.participant_id)),
        operation: row.operation,
      }))
    const decisions = db
      .prepare(
        `SELECT decision_revision AS decisionRevision, operation, created_at AS createdAt,
      participant_id AS participantId, answer_revision AS answerRevision FROM question_decisions
      WHERE flow_id = ? AND question_id = ? ORDER BY decision_revision`,
      )
      .all(flowId, questionId)
    return historySchema.parse({
      flowId,
      question,
      questionRevision: initialQuestionRevision,
      answers,
      decisions,
    })
  })
}
