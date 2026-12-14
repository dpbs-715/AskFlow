import { computed, reactive, ref } from 'vue'
import {
  answerSchemaFor,
  type Confirmation,
  type FlowDefinition,
  type OtherAnswer,
  type PublicFlow,
  type Question,
  type Snapshot,
} from '@askflow/contracts'
import type { PublicClient } from '@askflow/client/public'
import { draftFrom, syncAnswer } from '../shared/answer-sync.ts'

export interface SharedSession {
  flow: PublicFlow
  client: PublicClient
}

function createEntry(
  question: Question,
  number: number,
  otherAnswers: OtherAnswer[],
  confirmation?: Confirmation,
  shared?: SharedSession,
  initial?: Snapshot,
) {
  const validator = answerSchemaFor(question)
  const answer = ref(draftFrom(question, initial))
  const discussing = ref(initial?.status === 'discussing')
  const hasAnswer = computed(() => validator.safeParse(answer.value).success)
  const sync =
    shared?.flow.participant && initial
      ? syncAnswer(shared.client, initial, {
          question,
          answer,
          discussing,
          hasAnswer,
          participantId: shared.flow.participant.id,
        })
      : undefined
  const counted = computed(() =>
    sync ? validator.safeParse(sync.accepted.answer).success : hasAnswer.value,
  )
  const flagged = computed(() => (sync ? sync.accepted.status === 'discussing' : discussing.value))
  const confirmed = !!confirmation
  return reactive({
    question,
    number,
    otherAnswers,
    confirmation,
    answer,
    discussing,
    hasAnswer,
    sync,
    counted,
    flagged,
    confirmed,
  })
}

export function createWorksheet(flow: FlowDefinition, shared?: SharedSession) {
  const snapshots = new Map(shared?.flow.answers.map((answer) => [answer.questionId, answer]))
  const confirmations = new Map(
    shared?.flow.confirmations.map((decision) => [decision.source.questionId, decision]),
  )
  const others = new Map<string, OtherAnswer[]>()
  for (const reply of shared?.flow.otherAnswers ?? []) {
    const group = others.get(reply.questionId)
    if (group) group.push(reply)
    else others.set(reply.questionId, [reply])
  }
  let number = 0
  return flow.sections.map((section) => ({
    id: section.id,
    title: section.title,
    entries: section.questions.map((question) =>
      createEntry(
        question,
        ++number,
        others.get(question.id) ?? [],
        confirmations.get(question.id),
        shared,
        snapshots.get(question.id),
      ),
    ),
  }))
}

export type Worksheet = ReturnType<typeof createWorksheet>
export type Entry = Worksheet[number]['entries'][number]
