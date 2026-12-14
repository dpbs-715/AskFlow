<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef } from 'vue'
import type { FlowDefinition } from '@askflow/contracts'
import { t } from '../i18n/index.ts'
import { animateEntrance } from '../motion.ts'
import MarkdownText from './MarkdownText.vue'

const { flow, confirmed = 0 } = defineProps<{
  flow: FlowDefinition
  confirmed?: number
}>()

const coverRoot = useTemplateRef<HTMLElement>('coverRoot')
let entrance: ReturnType<typeof animateEntrance> = null

const sectionCount = computed(() => flow.sections.length)
const questionCount = computed(() =>
  flow.sections.reduce((total, section) => total + section.questions.length, 0),
)

onMounted(() => {
  entrance = animateEntrance(coverRoot.value, '.cover-reveal', {
    y: 12,
    duration: 0.44,
    stagger: 0.055,
    ease: 'power3.out',
  })
})

onUnmounted(() => {
  entrance?.revert()
})
</script>

<template>
  <section ref="coverRoot" class="cover-sheet" :aria-label="flow.title">
    <div class="container cover-grid">
      <aside class="cover-rail cover-reveal">
        <dl class="cover-meta">
          <div class="meta-item">
            <dt class="meta-num">{{ String(sectionCount).padStart(2, '0') }}</dt>
            <dd class="meta-label">{{ t.sectionCount }}</dd>
          </div>
          <div class="meta-item">
            <dt class="meta-num">{{ String(questionCount).padStart(2, '0') }}</dt>
            <dd class="meta-label">{{ t.questionCount }}</dd>
          </div>
          <div v-if="confirmed > 0" class="meta-item is-confirmed">
            <dt class="meta-num">{{ String(confirmed).padStart(2, '0') }}</dt>
            <dd class="meta-label">{{ t.confirmedCount }}</dd>
          </div>
        </dl>
      </aside>

      <div class="cover-main">
        <h1 class="cover-reveal">{{ flow.title }}</h1>

        <MarkdownText
          v-if="flow.description"
          class="cover-lead cover-reveal"
          :source="flow.description"
        />

        <div class="cover-divider cover-reveal" aria-hidden="true" />

        <div class="cover-actions cover-reveal">
          <slot />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cover-sheet {
  position: relative;
  width: 100%;
  min-height: calc(100dvh - var(--header-height));
  background: var(--cover-bg);
}

.cover-grid {
  display: grid;
  grid-template-columns: 13.5rem minmax(0, 42rem);
  justify-content: space-between;
  gap: 4rem;
  align-items: start;
  padding-block: clamp(4.5rem, 14vh, 9rem) clamp(3rem, 7vh, 5.5rem);
}

.cover-rail {
  padding-top: 0.75rem;
}

.cover-meta {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  font-variant-numeric: tabular-nums;
}

.meta-item {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
}

.meta-num {
  color: var(--ink);
  font-weight: 500;
}

.meta-label {
  margin: 0;
  text-transform: uppercase;
  color: var(--muted);
}

.meta-item.is-confirmed .meta-num,
.meta-item.is-confirmed .meta-label {
  color: var(--accent);
}

h1 {
  font-size: clamp(2.35rem, 4.6vw, 3.6rem);
  line-height: 1.09;
  letter-spacing: -0.02em;
  color: var(--ink);
}

.cover-lead {
  margin-top: 1.5rem;
  max-width: 36rem;
  color: var(--body);
}

.cover-divider {
  margin-block: clamp(2.1rem, 4.5vh, 3rem) clamp(1.75rem, 3.5vh, 2.5rem);
  height: 1px;
  background: var(--line);
}

@media (max-width: 65rem) {
  .cover-grid {
    grid-template-columns: 12.5rem minmax(0, 1fr);
    gap: 2.5rem;
  }
}

@media (max-width: 54rem) {
  .cover-grid {
    display: block;
    padding-block: clamp(2.5rem, 8vh, 4.5rem) 3.5rem;
  }
  .cover-rail {
    padding-top: 0;
    margin-bottom: 1.5rem;
  }
  .cover-meta {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0.45rem 0.95rem;
  }
  .meta-item {
    gap: 0.4rem;
  }
  .meta-item + .meta-item::before {
    content: '';
    width: 3px;
    height: 3px;
    border-radius: 9999px;
    background: var(--control-line);
    align-self: center;
    margin-right: 0.55rem;
  }
  h1 {
    font-size: clamp(2rem, 8.2vw, 2.5rem);
    line-height: 1.12;
  }
  .cover-lead {
    margin-top: 1.15rem;
  }
  .cover-divider {
    margin-block: 1.75rem 1.5rem;
  }
}
</style>
