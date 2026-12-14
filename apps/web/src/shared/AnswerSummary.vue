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
</script>

<template>
  <div class="summary" :class="{ conclusion: confirmedAt }">
    <div v-if="confirmedAt" class="byline">
      <strong>{{ t.conclusion }}</strong>
      <time :datetime="confirmedAt">{{ new Date(confirmedAt).toLocaleString(language) }}</time>
    </div>
    <div v-else class="byline">
      <strong>{{ other ? snapshot.updatedBy : t.myAnswer }}</strong>
      <span v-if="legacy">{{ t.legacy }}</span>
      <span :class="{ flagged: snapshot.status === 'discussing' }">{{ t[snapshot.status] }}</span>
    </div>
    <p v-if="content">{{ content }}</p>
    <p v-if="snapshot.answer?.note">{{ t.note }}: {{ snapshot.answer.note }}</p>
    <small v-if="confirmedAt">{{ t.basedOn }} {{ snapshot.updatedBy }}</small>
    <small v-else-if="snapshot.updatedAt"
      >{{ t.lastEdit }} <template v-if="!other">{{ snapshot.updatedBy }} · </template>
      {{ new Date(snapshot.updatedAt).toLocaleString(language) }}</small
    >
  </div>
</template>

<style scoped>
.summary {
  padding-block: 0.85rem;
  color: var(--body);
}
.conclusion {
  background: var(--blue-wash);
  border-radius: var(--radius-field);
  margin-top: 1rem;
  padding: 0.85rem 1rem;
}
.conclusion strong {
  color: var(--blue-dark);
}
.byline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3rem 0.8rem;
  color: var(--muted);
  font-size: 0.85rem;
}
.flagged {
  color: var(--amber);
}
strong {
  font-size: 0.95rem;
  color: var(--ink);
}
p {
  white-space: pre-wrap;
  margin-block: 0.35rem;
}
small {
  color: var(--muted);
}
</style>
