<script setup lang="ts">
import { inject, onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import type { FlowDefinition } from '@askflow/contracts'
import { animateEntrance, bookTurningKey } from '../motion.ts'
import { createWorksheet, type SharedSession } from './worksheet.ts'
import FlowIndex from './FlowIndex.vue'
import QuestionCard from './QuestionCard.vue'
import MarkdownText from './MarkdownText.vue'

const { flow, shared } = defineProps<{
  flow: FlowDefinition
  shared?: SharedSession
}>()
const emit = defineEmits<{ edit: [] }>()
const worksheetRoot = useTemplateRef<HTMLElement>('worksheetRoot')
const bookTurning = inject(bookTurningKey, null)
const sections = createWorksheet(flow, shared)
let entrance: ReturnType<typeof animateEntrance> = null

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

onMounted(() => {
  if (shared) window.addEventListener('beforeunload', warnBeforeLeaving)
  const underBookTurn = Boolean(
    bookTurning?.value || worksheetRoot.value?.closest('.book-stage.turning'),
  )
  if (!underBookTurn) {
    entrance = animateEntrance(worksheetRoot.value, '.flow-head, main > section', {
      y: 12,
      duration: 0.42,
      stagger: 0.05,
      ease: 'power3.out',
    })
  }
})

onUnmounted(() => {
  entrance?.revert()
  if (shared) window.removeEventListener('beforeunload', warnBeforeLeaving)
})
</script>

<template>
  <div ref="worksheetRoot" class="container worksheet">
    <FlowIndex :sections="sections" :shared="!!shared" />
    <main>
      <header class="flow-head">
        <h1>{{ flow.title }}</h1>
        <MarkdownText v-if="flow.description" class="lead" :source="flow.description" />
        <slot />
      </header>
      <section
        v-for="(section, index) in sections"
        :id="`section-${index}`"
        :key="section.id"
        tabindex="-1"
      >
        <div class="section-head">
          <span class="section-num" aria-hidden="true">{{
            String(index + 1).padStart(2, '0')
          }}</span>
          <h2>{{ section.title }}</h2>
        </div>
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
  grid-template-columns: 13.5rem minmax(0, 42rem);
  justify-content: space-between;
  gap: 4rem;
  align-items: start;
  padding-block: 4rem 6rem;
}
.flow-head {
  padding-bottom: 2.5rem;
}
h1 {
  font-size: clamp(2rem, 3.6vw, 2.75rem);
  line-height: 1.14;
  letter-spacing: -0.015em;
  color: var(--ink);
}
.lead {
  margin-top: 1.15rem;
  max-width: 38rem;
  color: var(--body);
}
section {
  padding-top: 2.75rem;
  border-top: 1px solid var(--line);
}
section + section {
  margin-top: 3.5rem;
}
.section-head {
  display: flex;
  align-items: baseline;
  gap: 0.85rem;
  margin-bottom: 2rem;
}
.section-num {
  font-family: var(--font-detail);
  font-size: 0.68rem;
  letter-spacing: 0.16em;
  color: var(--accent);
}
h2 {
  font-size: 1.55rem;
  line-height: 1.25;
  letter-spacing: 0;
  color: var(--ink);
}
@media (max-width: 65rem) {
  .worksheet {
    gap: 2.5rem;
    grid-template-columns: 12.5rem minmax(0, 1fr);
  }
}
@media (max-width: 54rem) {
  .worksheet {
    display: block;
    padding-block: 0 4rem;
  }
  main {
    padding-top: 2.25rem;
  }
  .flow-head {
    padding-bottom: 2rem;
  }
  h1 {
    font-size: 1.9rem;
  }
  h2 {
    font-size: 1.35rem;
  }
  section {
    padding-top: 2rem;
  }
  section + section {
    margin-top: 2.5rem;
  }
  .section-head {
    margin-bottom: 1.5rem;
  }
}
</style>
