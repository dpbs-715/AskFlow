<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import {
  inputLimits,
  type Answer,
  type Confirmation,
  type OtherAnswer,
  type Question,
} from '@askflow/contracts'
import { t } from '../i18n/index.ts'
import { createRevealHooks } from '../motion.ts'
import AnswerSummary from '../shared/AnswerSummary.vue'
import SaveStatus from '../shared/SaveStatus.vue'
import type { AnswerSync } from '../shared/answer-sync.ts'
import ChoiceInput from './ChoiceInput.vue'
import MarkdownText from './MarkdownText.vue'

const reveal = createRevealHooks()
onUnmounted(reveal.cleanup)

const { question, number, hasAnswer, sync, readOnly, otherAnswers, confirmation } = defineProps<{
  question: Question
  confirmation?: Confirmation
  otherAnswers: OtherAnswer[]
  number: number
  hasAnswer: boolean
  readOnly: boolean
  sync?: AnswerSync
}>()
const editing = ref(!sync?.accepted.revision)
const locked = computed(() => readOnly || sync?.blocked)
const answer = defineModel<Answer>({ required: true })
const discussing = defineModel<boolean>('discussing', { required: true })
const noteOpen = ref(!!answer.value.note)
const note = computed({
  get: () => answer.value.note ?? '',
  set: (note: string) => {
    answer.value = { ...answer.value, note }
  },
})
const text = computed({
  get: () => ('text' in answer.value ? answer.value.text : ''),
  set: (text: string) => {
    answer.value = { text, note: answer.value.note }
  },
})
function flushOnExit(event: FocusEvent) {
  if (
    event.relatedTarget instanceof Node &&
    (event.currentTarget as HTMLElement).contains(event.relatedTarget)
  )
    return
  sync?.flush()
}
</script>

<template>
  <article
    :id="`question-${number}`"
    :aria-labelledby="`prompt-${number}`"
    tabindex="-1"
    @focusout="flushOnExit"
  >
    <div class="question-head">
      <h3 :id="`prompt-${number}`">
        <span>{{ String(number).padStart(2, '0') }}</span> {{ question.title }}
      </h3>
      <div v-if="question.required || question.priority === 'high'" class="meta">
        <span v-if="question.required">{{ t.required }}</span>
        <span v-if="question.priority === 'high'" class="priority">{{ t.priority }}</span>
      </div>
    </div>
    <MarkdownText v-if="question.description" class="description" :source="question.description" />
    <AnswerSummary
      v-if="confirmation"
      :snapshot="confirmation.source"
      :question="question"
      :confirmed-at="confirmation.confirmedAt"
    />
    <template v-if="sync && !editing">
      <AnswerSummary :snapshot="sync.accepted" :question="question" />
      <button v-if="!locked" class="edit-answer" type="button" @click="editing = true">
        {{ t.edit }}
      </button>
    </template>
    <template v-else-if="!confirmation">
      <fieldset class="response" :disabled="locked" :aria-labelledby="`prompt-${number}`">
        <textarea
          v-if="question.type === 'text'"
          v-model="text"
          :placeholder="t.writeAnswer"
          :maxlength="inputLimits.answer"
          :aria-labelledby="`prompt-${number}`"
        />
        <ChoiceInput v-else v-model="answer" :question="question" />
      </fieldset>
      <div v-if="!locked" class="actions">
        <button
          v-if="question.allowNote"
          type="button"
          :aria-expanded="noteOpen"
          @click="noteOpen = !noteOpen"
        >
          {{ noteOpen ? t.hideNote : note ? t.showNote : t.addNote }}
        </button>
        <button
          type="button"
          :class="{ flagged: discussing }"
          :disabled="sync?.busy || (discussing && !hasAnswer)"
          @click="discussing = !discussing"
        >
          {{ discussing ? t.resolve : t.discuss }}
        </button>
        <span v-if="discussing" class="status flagged" role="status">{{ t.discussing }}</span>
        <span v-else-if="!sync && hasAnswer" class="status" role="status">{{ t.answered }}</span>
      </div>
      <Transition
        :css="false"
        @enter="reveal.onEnter"
        @enter-cancelled="reveal.onCancel"
        @leave="reveal.onLeave"
        @leave-cancelled="reveal.onCancel"
      >
        <p v-if="discussing && !hasAnswer" class="hint">
          {{ t.resolveHint }}
        </p>
      </Transition>
      <Transition
        :css="false"
        @enter="reveal.onEnter"
        @enter-cancelled="reveal.onCancel"
        @leave="reveal.onLeave"
        @leave-cancelled="reveal.onCancel"
      >
        <textarea
          v-if="noteOpen"
          v-model="note"
          :aria-label="t.note"
          :placeholder="t.noteHint"
          :readonly="locked"
          :maxlength="inputLimits.note"
        />
      </Transition>
      <SaveStatus v-if="sync" :sync="sync" />
    </template>
    <details v-if="otherAnswers.length" open class="replies">
      <summary>{{ t.otherAnswers }} ({{ otherAnswers.length }})</summary>
      <ul>
        <li v-for="(reply, index) in otherAnswers" :key="index">
          <AnswerSummary
            :snapshot="reply"
            :question="question"
            :other="true"
            :legacy="reply.legacy"
          />
        </li>
      </ul>
    </details>
  </article>
</template>

<style scoped>
article {
  padding: 0;
}
article + article {
  margin-top: 2.5rem;
  padding-top: 2.5rem;
  border-top: 1px solid var(--line);
}
.question-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.4rem 1.25rem;
}
h3 {
  font-size: 1.08rem;
  font-weight: 500;
  color: var(--ink);
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
h3 span {
  flex: none;
  white-space: nowrap;
  font-family: var(--font-detail);
  color: var(--accent);
  font-weight: 400;
  font-size: 0.78rem;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
}
.meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-family: var(--font-detail);
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.meta .priority {
  color: var(--discuss);
}
.description {
  margin-top: 0.8rem;
}
.response {
  margin: 1.15rem 0 0;
  padding: 0;
  min-width: 0;
  border: 0;
}
.response:disabled :deep(label) {
  cursor: default;
}
.edit-answer {
  margin-top: 0.25rem;
  color: var(--accent);
  font-size: 0.84rem;
}
.edit-answer:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.replies {
  margin-top: 1.25rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--line);
}
summary {
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 500;
  padding-block: 0.4rem;
  color: var(--muted);
}
summary:hover {
  color: var(--ink);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
li + li {
  border-top: 1px solid var(--line);
}
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem 1.35rem;
  margin-top: 0.85rem;
}
.actions button {
  min-height: 2.25rem;
  font-size: 0.82rem;
  font-weight: 450;
  color: var(--muted);
}
.actions button:hover:enabled {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.status {
  margin-left: auto;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  color: var(--accent);
}
.actions button.flagged,
.flagged,
.hint {
  color: var(--discuss);
}
.hint {
  font-size: 0.82rem;
  margin-top: 0.35rem;
}
article > textarea {
  margin-top: 0.75rem;
}
@media (max-width: 38rem) {
  article + article {
    margin-top: 2rem;
    padding-top: 2rem;
  }
  h3 {
    font-size: 1.02rem;
    gap: 0.55rem;
  }
  .actions {
    column-gap: 1rem;
  }
  .actions button {
    min-height: 2.5rem;
  }
}
</style>
