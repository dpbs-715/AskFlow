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
    y: 14,
    duration: 0.46,
    stagger: 0.06,
    ease: 'power3.out',
  })
})

onUnmounted(() => {
  entrance?.revert()
})
</script>

<template>
  <div ref="coverRoot" class="cover-page">
    <div class="folio-sheet">
      <div class="folio-shade" aria-hidden="true" />
      <div class="folio-inner">
        <div class="folio-meta cover-reveal">
          <span>{{ String(sectionCount).padStart(2, '0') }} {{ t.sectionCount }}</span>
          <span class="dot" aria-hidden="true" />
          <span>{{ String(questionCount).padStart(2, '0') }} {{ t.questionCount }}</span>
          <template v-if="confirmed > 0">
            <span class="dot" aria-hidden="true" />
            <span class="confirmed">{{ confirmed }} {{ t.confirmedCount }}</span>
          </template>
        </div>

        <h1 class="cover-reveal">{{ flow.title }}</h1>

        <MarkdownText
          v-if="flow.description"
          class="folio-lead cover-reveal"
          :source="flow.description"
        />

        <div class="folio-divider cover-reveal" aria-hidden="true" />

        <div class="folio-actions cover-reveal">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cover-page {
  min-height: calc(100dvh - var(--header-height));
  display: grid;
  place-items: center;
  padding: clamp(2rem, 6vh, 4.5rem) 1.25rem;
}

.folio-sheet {
  position: relative;
  width: min(44rem, 100%);
  background: var(--surface);
  border: 1px solid var(--control-line);
  padding: clamp(2.25rem, 5.5vw, 4.25rem) clamp(1.5rem, 5.5vw, 4rem) clamp(2.25rem, 5.5vw, 4.25rem)
    clamp(2rem, 6.2vw, 4.5rem);
  transform-style: preserve-3d;
  backface-visibility: hidden;
  will-change: transform, opacity;
}

/* Subtle left book-spine binding crease */
.folio-sheet::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 12px;
  width: 1px;
  background: var(--line);
  pointer-events: none;
}

/* Subtle right-edge folio page stack */
.folio-sheet::after {
  content: '';
  position: absolute;
  top: 6px;
  right: -5px;
  bottom: 6px;
  width: 4px;
  border-top: 1px solid var(--line);
  border-right: 1px solid var(--control-line);
  border-bottom: 1px solid var(--line);
  background: var(--bg);
  pointer-events: none;
}

.folio-shade {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--ink) 24%, transparent) 0%,
    color-mix(in srgb, var(--ink) 6%, transparent) 24%,
    transparent 58%,
    color-mix(in srgb, var(--ink) 14%, transparent) 100%
  );
  z-index: 2;
}

.folio-inner {
  position: relative;
  z-index: 1;
}

.folio-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.55rem 0.7rem;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}

.folio-meta .dot {
  width: 3px;
  height: 3px;
  border-radius: 9999px;
  background: var(--control-line);
}

.folio-meta .confirmed {
  color: var(--accent);
}

h1 {
  margin-top: 1.5rem;
  font-size: clamp(2rem, 4.2vw, 3rem);
  line-height: 1.14;
  letter-spacing: -0.015em;
  color: var(--ink);
}

.folio-lead {
  margin-top: 1.35rem;
  max-width: 36rem;
  color: var(--body);
}

.folio-divider {
  margin-block: 2.25rem 2rem;
  height: 1px;
  background: var(--line);
}

@media (max-width: 38rem) {
  .folio-sheet::after {
    display: none;
  }
  .folio-divider {
    margin-block: 1.75rem 1.5rem;
  }
}
</style>
