import { computed, onScopeDispose, reactive, shallowRef, ref, watch, type Ref } from 'vue'
import { ApiError, type PublicClient } from '@askflow/client/public'
import {
  hasResponse,
  type Answer,
  type AnswerWrite,
  type Operation,
  type Question,
  type Snapshot,
} from '@askflow/contracts'

export function draftFrom(question: Question, saved?: Snapshot): Answer {
  const answer = saved?.answer
  if (hasResponse(answer)) {
    return { ...answer }
  }
  return question.type === 'text'
    ? { text: '', note: answer?.note }
    : { selectedOptionIds: [], note: answer?.note }
}

interface Editor {
  question: Question
  answer: Ref<Answer>
  discussing: Ref<boolean>
  hasAnswer: Readonly<Ref<boolean>>
  participantId: string
}

type Phase =
  | 'idle'
  | 'pending'
  | 'saving'
  | 'saved'
  | 'failed'
  | 'rateLimited'
  | 'invalidAnswer'
  | 'staleAnswer'
  | 'identityLost'
  | 'locked'
  | 'invalidLink'
  | 'incomplete'
interface Submission {
  key: string
  operation: Operation
  input: AnswerWrite
  generation: number
}
const textDelay = 450

function submission(editor: Editor, current: Snapshot, generation: number): Submission | undefined {
  const { discussing, hasAnswer, answer } = editor
  const inDiscussion = current.status === 'discussing'
  let operation: Operation = 'answer'
  if (discussing.value && (!inDiscussion || !hasAnswer.value)) operation = 'discuss'
  if (!discussing.value && inDiscussion) operation = 'resolve'
  if (!hasAnswer.value && (operation !== 'discuss' || hasResponse(current.answer))) return
  const input: AnswerWrite = {
    expectedParticipantId: editor.participantId,
    expectedQuestionRevision: current.questionRevision,
    expectedRevision: current.revision,
  }
  if (hasAnswer.value) input.answer = answer.value
  else if (answer.value.note !== undefined) input.answer = { note: answer.value.note }
  return { input, operation, key: crypto.randomUUID(), generation }
}

export function syncAnswer(client: PublicClient, initial: Snapshot, editor: Editor) {
  const { question, answer, discussing } = editor
  const accepted = shallowRef(initial)
  const phase = ref<Phase>('idle')
  const blocked = computed(
    () =>
      phase.value === 'staleAnswer' ||
      phase.value === 'identityLost' ||
      phase.value === 'locked' ||
      phase.value === 'invalidLink',
  )
  const dirty = computed(() => phase.value !== 'idle' && phase.value !== 'saved')
  const busy = computed(() => phase.value === 'saving')
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: Submission | undefined
  let disposed = false

  function reject(error: unknown) {
    if (!(error instanceof ApiError) || error.failure.code === 'internal') {
      // A transport error may follow a commit. Retry this exact operation before any newer edit.
      phase.value = 'failed'
      return
    }
    pending = undefined
    const { code } = error.failure
    if (code === 'revision_conflict') phase.value = 'staleAnswer'
    else if (code === 'participant_required') phase.value = 'identityLost'
    else if (code === 'closed' || code === 'confirmed') phase.value = 'locked'
    else if (code === 'not_found') phase.value = 'invalidLink'
    else if (code === 'rate_limited') phase.value = 'rateLimited'
    else phase.value = 'invalidAnswer'
  }

  async function send() {
    if (disposed || busy.value) return
    clearTimeout(timer)
    const sent = pending ?? submission(editor, accepted.value, generation)
    if (!sent) {
      phase.value = 'incomplete'
      return
    }
    pending = sent
    phase.value = 'saving'
    try {
      const saved = await client.write(question.id, sent.operation, sent.input, sent.key)
      if (disposed) return
      accepted.value = saved
      pending = undefined
      if (sent.generation === generation) {
        phase.value = 'saved'
      } else {
        phase.value = 'pending'
        void send()
      }
    } catch (error) {
      if (!disposed) reject(error)
    }
  }

  watch(
    [answer, discussing],
    ([draft, flagged], [previous, wasFlagged]) => {
      generation++
      if (pending || blocked.value || phase.value === 'rateLimited') return
      clearTimeout(timer)
      phase.value = 'pending'
      const choiceChanged =
        'selectedOptionIds' in draft &&
        (!('selectedOptionIds' in previous) ||
          draft.selectedOptionIds !== previous.selectedOptionIds)
      if (choiceChanged || flagged !== wasFlagged) void send()
      else timer = setTimeout(send, textDelay)
    },
    { flush: 'sync' },
  )

  onScopeDispose(() => {
    disposed = true
    clearTimeout(timer)
  })
  return reactive({
    accepted,
    blocked,
    phase,
    busy,
    dirty,
    flush: () => {
      if (phase.value === 'pending') void send()
    },
    retry: () => {
      if (phase.value === 'failed' || phase.value === 'rateLimited') void send()
    },
  })
}

export type AnswerSync = ReturnType<typeof syncAnswer>
