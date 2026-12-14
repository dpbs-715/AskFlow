<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Flag, MessageCircle, NotebookPen } from '@lucide/vue'
import {
  inputLimits,
  type Answer,
  type Confirmation,
  type OtherAnswer,
  type Question,
} from '@askflow/contracts'
import { t } from '../i18n/index.ts'
import AnswerSummary from '../shared/AnswerSummary.vue'
import SaveStatus from '../shared/SaveStatus.vue'
import type { AnswerSync } from '../shared/answer-sync.ts'
import ChoiceInput from './ChoiceInput.vue'
import MarkdownText from './MarkdownText.vue'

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
    <h3 :id="`prompt-${number}`">
      <span>{{ String(number).padStart(2, '0') }}</span> {{ question.title }}
    </h3>
    <div class="meta">
      <span>{{ t[question.type] }}</span>
      <span v-if="question.required">{{ t.required }}</span>
      <span v-if="question.priority === 'high'"><Flag :size="13" /> {{ t.priority }}</span>
    </div>
    <MarkdownText v-if="question.description" :source="question.description" />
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
          <NotebookPen :size="16" /> {{ noteOpen ? t.hideNote : note ? t.showNote : t.addNote }}
        </button>
        <button
          type="button"
          :class="{ flagged: discussing }"
          :disabled="sync?.busy || (discussing && !hasAnswer)"
          @click="discussing = !discussing"
        >
          <MessageCircle :size="16" /> {{ discussing ? t.resolve : t.discuss }}
        </button>
        <span v-if="discussing" class="status flagged" role="status">{{ t.discussing }}</span>
        <span v-else-if="!sync && hasAnswer" class="status" role="status"
          ><Check :size="16" /> {{ t.answered }}</span
        >
      </div>
      <p v-if="discussing && !hasAnswer" class="hint">
        {{ t.resolveHint }}
      </p>
      <textarea
        v-if="noteOpen"
        v-model="note"
        :aria-label="t.note"
        :placeholder="t.noteHint"
        :readonly="locked"
        :maxlength="inputLimits.note"
      />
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
  padding: 1.6rem 1.75rem 1rem;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 0.9rem;
}
article + article {
  margin-top: 1.35rem;
}
h3 {
  font-size: 1.25rem;
  font-weight: 650;
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
h3 span {
  flex: none;
  white-space: nowrap;
  color: var(--blue);
  font-weight: 650;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
}
.meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.3rem 0.7rem;
  margin: 0.55rem 0 1rem;
  font-size: 0.8rem;
  color: var(--muted);
}
.meta span {
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
}
.meta span + span::before {
  content: '';
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--field-line);
  margin-right: 0.4rem;
}
.meta svg {
  color: var(--amber);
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
  color: var(--blue);
}
.replies {
  margin-top: 0.9rem;
  padding-top: 0.55rem;
  border-top: 1px solid var(--line);
}
summary {
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 600;
  padding-block: 0.6rem;
  color: var(--body);
}
summary:hover {
  color: var(--blue);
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
  gap: 0.2rem 1.3rem;
  margin-top: 1.25rem;
  border-top: 1px solid var(--line);
  padding-top: 0.6rem;
  color: var(--body);
}
button {
  min-height: 2.5rem;
}
button:hover:enabled {
  color: var(--blue);
}
.status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--blue);
  margin-left: auto;
  font-size: 0.85rem;
  font-weight: 600;
}
.flagged,
.hint {
  color: var(--amber);
}
.hint {
  font-size: 0.875rem;
  margin-top: 0.35rem;
}
article > textarea {
  margin-block: 0.6rem;
}
@media (max-width: 38rem) {
  article {
    padding: 1.15rem 1rem 0.8rem;
  }
  h3 {
    font-size: 1.125rem;
    gap: 0.5rem;
  }
  .meta {
    gap: 0.25rem 0.45rem;
  }
  .meta span + span::before {
    margin-right: 0.15rem;
  }
  .actions {
    column-gap: 0.85rem;
  }
  .actions button {
    font-size: 0.82rem;
    min-height: 2.75rem;
  }
}
</style>
