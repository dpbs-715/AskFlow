<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import { Layers } from '@lucide/vue'
import type { FlowDefinition } from '@askflow/contracts'
import { t } from '../i18n/index.ts'
import { createWorksheet, type SharedSession } from './worksheet.ts'
import FlowIndex from './FlowIndex.vue'
import QuestionCard from './QuestionCard.vue'
import MarkdownText from './MarkdownText.vue'

const { flow, isExample, shared } = defineProps<{
  flow: FlowDefinition
  isExample?: boolean
  shared?: SharedSession
}>()
const emit = defineEmits<{ edit: [] }>()
const sections = createWorksheet(flow, shared)
if (!shared)
  watch(
    () => sections,
    () => emit('edit'),
    { deep: true, once: true },
  )

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  if (sections.some((section) => section.entries.some((entry) => entry.sync?.dirty))) {
    event.preventDefault()
    event.returnValue = true
  }
}
if (shared) {
  onMounted(() => window.addEventListener('beforeunload', warnBeforeLeaving))
  onUnmounted(() => window.removeEventListener('beforeunload', warnBeforeLeaving))
}
</script>

<template>
  <div class="container worksheet">
    <FlowIndex :sections="sections" :shared="!!shared" />
    <main>
      <div class="title-line">
        <h1>{{ flow.title }}</h1>
        <span v-if="isExample">{{ t.example }}</span>
      </div>
      <MarkdownText v-if="flow.description" :source="flow.description" />
      <slot />
      <section
        v-for="(section, index) in sections"
        :id="`section-${index}`"
        :key="section.id"
        tabindex="-1"
      >
        <h2><Layers :size="20" /> {{ section.title }}</h2>
        <QuestionCard
          v-for="entry in section.entries"
          :key="entry.question.id"
          v-model="entry.answer"
          v-model:discussing="entry.discussing"
          :question="entry.question"
          :number="entry.number"
          :has-answer="entry.hasAnswer"
          :sync="entry.sync"
          :other-answers="entry.otherAnswers"
          :confirmation="entry.confirmation"
          :read-only="
            !!shared && (!entry.sync || shared.flow.status === 'closed' || entry.confirmed)
          "
        />
      </section>
    </main>
  </div>
</template>

<style scoped>
.worksheet {
  display: grid;
  grid-template-columns: 15.5rem minmax(0, 1fr);
  gap: 3.25rem;
  align-items: start;
  padding-block: 2.75rem 5rem;
}
.title-line {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 0.7rem;
}
h1 {
  font-size: 2rem;
  letter-spacing: -0.035em;
}
.title-line span {
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
  border: 1px solid var(--control-line);
  border-radius: var(--radius-badge);
  padding: 0.12rem 0.45rem;
}
section {
  margin-top: 2.15rem;
}
h2 {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin-bottom: 1rem;
  font-size: 1.15rem;
}
h2 svg {
  color: var(--blue);
}
@media (max-width: 65rem) {
  .worksheet {
    gap: 2rem;
    grid-template-columns: 13.5rem minmax(0, 1fr);
  }
}
@media (max-width: 54rem) {
  .worksheet {
    display: block;
    padding-block: 0 3rem;
  }
  main {
    padding-top: 1.5rem;
  }
  h1 {
    font-size: 1.625rem;
  }
  .title-line {
    gap: 0.5rem;
  }
  section {
    margin-top: 1.75rem;
  }
}
</style>
