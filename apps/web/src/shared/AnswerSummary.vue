<script setup lang="ts">
import { computed } from 'vue'
import type { Question, Snapshot } from '@askflow/contracts'
import { language, t } from '../i18n/index.ts'

const { question, snapshot, other, legacy, confirmedAt } = defineProps<{
  question: Question
  confirmedAt?: string
  snapshot: Snapshot
  other?: boolean
  legacy?: boolean
}>()
const content = computed(() => {
  const answer = snapshot.answer
  if (!answer) return ''
  if ('text' in answer) return answer.text
  if ('customAnswer' in answer) return answer.customAnswer
  if ('selectedOptionIds' in answer && question.type !== 'text') {
    return question.options
      .filter((option) => answer.selectedOptionIds.includes(option.id))
      .map((option) => option.label)
      .join('\n')
  }
  return ''
})
const formattedTime = computed(() => {
  const iso = confirmedAt ?? snapshot.updatedAt
  return iso ? new Date(iso).toLocaleString(language.value) : ''
})
</script>

<template>
  <div class="summary" :class="{ conclusion: confirmedAt, 'is-other': other }">
    <div v-if="confirmedAt" class="byline">
      <strong>{{ t.conclusion }}</strong>
      <time :datetime="confirmedAt">{{ formattedTime }}</time>
    </div>
    <div v-else class="byline">
      <strong>{{ other ? snapshot.updatedBy : t.myAnswer }}</strong>
      <span v-if="legacy" class="tag">{{ t.legacy }}</span>
      <span class="tag" :class="{ flagged: snapshot.status === 'discussing' }">{{
        t[snapshot.status]
      }}</span>
      <time v-if="other && snapshot.updatedAt" class="reply-time" :datetime="snapshot.updatedAt">{{
        formattedTime
      }}</time>
    </div>
    <p v-if="content" class="answer-text">{{ content }}</p>
    <p v-if="snapshot.answer?.note" class="note-line">
      <span class="note-label">{{ t.note }}</span>
      <span>{{ snapshot.answer.note }}</span>
    </p>
    <small v-if="confirmedAt">{{ t.basedOn }} {{ snapshot.updatedBy }}</small>
    <small v-else-if="!other && snapshot.updatedAt"
      >{{ t.lastEdit }} {{ snapshot.updatedBy }} · {{ formattedTime }}</small
    >
  </div>
</template>

<style scoped>
.summary {
  padding-block: 0.9rem;
  color: var(--body);
}
.is-other {
  padding-block: 0.78rem;
}
.conclusion {
  background: var(--accent-wash);
  border: 1px solid var(--accent-line);
  margin-top: 1.1rem;
  padding: 0.95rem 1.1rem;
}
.conclusion strong {
  color: var(--accent);
}
.byline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.65rem;
  color: var(--muted);
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.04em;
}
.tag {
  font-size: 0.7rem;
}
.flagged {
  color: var(--discuss);
}
.reply-time {
  margin-left: auto;
  font-size: 0.68rem;
  color: var(--muted);
  opacity: 0.8;
  font-variant-numeric: tabular-nums;
}
strong {
  font-family: var(--font-body);
  font-size: 0.88rem;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--ink);
}
.answer-text {
  white-space: pre-wrap;
  margin: 0.4rem 0 0;
  font-size: 0.92rem;
  color: var(--ink);
  line-height: 1.65;
}
.is-other .answer-text {
  font-size: 0.875rem;
  color: var(--body);
}
.note-line {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  white-space: pre-wrap;
  margin: 0.45rem 0 0;
  padding-left: 0.65rem;
  border-left: 2px solid var(--control-line);
  color: var(--body);
  font-size: 0.84rem;
  line-height: 1.6;
}
.note-label {
  flex: none;
  font-family: var(--font-detail);
  font-size: 0.68rem;
  letter-spacing: 0.05em;
  color: var(--muted);
}
small {
  display: block;
  margin-top: 0.4rem;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  color: var(--muted);
}
</style>
