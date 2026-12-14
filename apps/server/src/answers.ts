import {
  answerSchemaFor,
  hasResponse,
  type AnswerWrite,
  type Operation,
  type Question,
  type Snapshot,
} from '@askflow/contracts'
import { FlowFailure, invalid } from './failure.ts'

export const initialQuestionRevision = 1

export function unanswered(questionId: string): Snapshot {
  return {
    questionId,
    questionRevision: initialQuestionRevision,
    revision: 0,
    status: 'unanswered',
    answer: null,
    updatedBy: null,
    updatedAt: null,
  }
}

export function nextAnswer(
  question: Question,
  current: Snapshot,
  operation: Operation,
  input: AnswerWrite,
  nickname: string,
): Snapshot {
  if (current.status === 'confirmed')
    throw new FlowFailure(409, { code: 'confirmed', latest: current })
  if (
    current.questionRevision !== input.expectedQuestionRevision ||
    current.revision !== input.expectedRevision
  ) {
    throw new FlowFailure(409, { code: 'revision_conflict', latest: current })
  }
  if (operation === 'resolve' && current.status !== 'discussing') invalid('status')
  if (operation === 'answer' && !hasResponse(input.answer)) invalid('answer')
  if (input.answer && !hasResponse(input.answer) && operation !== 'discuss') invalid('answer')

  const discussing =
    operation === 'discuss' || (operation === 'answer' && current.status === 'discussing')
  // Omission preserves conditions. An explicit empty string removes them.
  const note = input.answer?.note ?? current.answer?.note
  if (note !== undefined && !question.allowNote) invalid('answer.note')
  const content = hasResponse(input.answer) ? input.answer : current.answer
  let answer: Snapshot['answer'] = note ? { note } : null
  if (hasResponse(content)) {
    const valid = answerSchemaFor(question).safeParse({ ...content, note: note || undefined })
    if (!valid.success) return invalid('answer')
    answer = valid.data
  } else if (!discussing) invalid('answer')

  return {
    questionId: question.id,
    questionRevision: current.questionRevision,
    revision: current.revision + 1,
    status: discussing ? 'discussing' : 'answered',
    answer,
    updatedBy: nickname,
    updatedAt: new Date().toISOString(),
  }
}
