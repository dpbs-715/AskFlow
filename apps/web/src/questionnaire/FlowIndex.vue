<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, ChevronDown, CircleCheck, Info, List, MessageCircle, Lock } from '@lucide/vue'
import { t } from '../i18n/index.ts'
import type { Entry, Worksheet } from './worksheet.ts'

const { sections, shared } = defineProps<{ sections: Worksheet; shared: boolean }>()
const expanded = ref(false)
const entries = sections.flatMap((section) => section.entries)
const answered = computed(() => entries.filter((entry) => entry.counted).length)
const flagged = computed(() => entries.filter((entry) => entry.flagged).length)
const confirmed = computed(() => entries.filter((entry) => entry.confirmed).length)

function questionLabel(entry: Entry) {
  const state = entry.confirmed
    ? t.value.confirmed
    : entry.flagged
      ? t.value.discussing
      : entry.counted
        ? t.value.answered
        : t.value.unanswered
  return `${t.value.question} ${entry.number}: ${entry.question.title} (${state})`
}
</script>

<template>
  <aside @keydown.esc="expanded = false">
    <button
      class="toggle"
      type="button"
      aria-controls="index"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <List :size="18" /> {{ t.sections }} <ChevronDown :size="16" />
      <span>{{ answered }} / {{ entries.length }} {{ t.answeredCount }}</span>
    </button>
    <div id="index" :class="{ expanded }">
      <div class="progress" aria-live="polite">
        <div class="pair">
          <strong>{{ shared ? t.myProgress : t.progress }}</strong>
          <b>{{ answered }} / {{ entries.length }}</b>
        </div>
        <progress :max="entries.length" :value="answered" :aria-label="t.questionsAnswered" />
        <p>
          <CircleCheck :size="16" /> {{ t.answered }} <span>{{ answered }}</span>
        </p>
        <p v-if="shared">
          <Lock :size="16" />{{ t.confirmed }} <span>{{ confirmed }}</span>
        </p>
        <p>
          <MessageCircle :size="16" /> {{ t.discussing }} <span>{{ flagged }}</span>
        </p>
      </div>
      <nav :aria-label="t.sections">
        <strong>{{ t.sections }}</strong>
        <div v-for="(section, index) in sections" :key="section.id" class="group">
          <a class="pair" :href="`#section-${index}`" @click="expanded = false">
            {{ section.title }}
            <span
              >{{ section.entries.filter((entry) => entry.counted).length }} /
              {{ section.entries.length }}</span
            >
          </a>
          <div class="numbers">
            <a
              v-for="entry in section.entries"
              :key="entry.question.id"
              :href="`#question-${entry.number}`"
              :aria-label="questionLabel(entry)"
              :title="questionLabel(entry)"
              :class="{ answered: entry.counted, discussing: entry.flagged }"
              @click="expanded = false"
            >
              {{ String(entry.number).padStart(2, '0') }}
              <Lock v-if="entry.confirmed" :size="13" />
              <MessageCircle v-else-if="entry.flagged" :size="13" />
              <Check v-else-if="entry.counted" :size="14" />
            </a>
          </div>
        </div>
      </nav>
      <p class="notice"><Info :size="16" /> {{ shared ? t.sharedNotice : t.localNotice }}</p>
    </div>
  </aside>
</template>

<style scoped>
aside {
  position: sticky;
  top: var(--sticky-offset);
  max-height: calc(100dvh - var(--sticky-offset) - 1rem);
  overflow: auto;
  font-variant-numeric: tabular-nums;
  font-size: 0.9rem;
}
#index {
  padding: 0.3rem 0.35rem;
}
.toggle {
  display: none;
}
strong {
  font-size: 1rem;
  letter-spacing: -0.015em;
}
.pair {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
}
.progress b {
  color: var(--blue);
}
progress {
  appearance: none;
  background: var(--line);
  display: block;
  width: 100%;
  height: 0.45rem;
  border: 0;
  border-radius: 1rem;
  overflow: hidden;
  margin: 0.85rem 0 1.15rem;
}
progress::-webkit-progress-bar {
  background: var(--line);
}
progress::-webkit-progress-value {
  background: var(--blue);
  border-radius: 1rem;
}
progress::-moz-progress-bar {
  background: var(--blue);
}
.progress p,
.notice {
  display: flex;
  color: var(--body);
  align-items: center;
  gap: 0.6rem;
  margin-top: 0.55rem;
}
.progress p span,
.toggle span {
  margin-left: auto;
}
.progress p:first-of-type svg {
  color: var(--blue);
}
.progress p:last-of-type svg {
  color: var(--amber);
}
nav {
  padding-block: 1.5rem;
  border-block: 1px solid var(--line);
  margin-block: 1.5rem;
}
.group {
  margin-top: 1.1rem;
}
.group + .group {
  margin-top: 1.5rem;
}
a {
  text-decoration: none;
}
a.pair {
  color: var(--body);
  font-weight: 550;
}
a.pair:hover {
  color: var(--blue);
  text-decoration: underline;
}
a.pair span {
  font-size: 0.8rem;
  color: var(--muted);
  white-space: nowrap;
}
.numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.65rem;
}
.numbers a {
  display: inline-flex;
  gap: 0.25rem;
  align-items: center;
  justify-content: center;
  width: 3.2rem;
  min-height: 2.4rem;
  font-size: 0.875rem;
  font-weight: 550;
  color: var(--body);
  background: var(--paper);
  border: 1px solid var(--control-line);
  border-radius: 0.45rem;
}
.numbers a.answered {
  background: var(--blue-wash);
  border-color: #b1c2f0;
  color: var(--blue-dark);
}
.numbers a.discussing {
  background: var(--amber-wash);
  border-color: #e6c691;
  color: var(--amber);
}
.numbers a:hover {
  border-color: currentColor;
}
.notice {
  align-items: start;
  font-size: 0.85rem;
  color: var(--muted);
}
.notice svg {
  margin-top: 0.18rem;
}
@media (max-width: 54rem) {
  aside {
    top: var(--header-height);
    z-index: 2;
    background: var(--canvas);
    border-bottom: 1px solid var(--line);
  }
  .toggle {
    display: flex;
    min-height: 3.25rem;
    width: 100%;
    padding-inline: 0.35rem;
  }
  .toggle:focus-visible {
    outline-offset: -3px;
  }
  .toggle span {
    color: var(--blue);
    font-size: 0.8rem;
  }
  .toggle[aria-expanded='true'] svg:last-of-type {
    transform: rotate(180deg);
  }
  #index {
    display: none;
    padding-block: 0.75rem 1.25rem;
  }
  #index.expanded {
    display: block;
  }
  .numbers a {
    min-height: 2.75rem;
  }
}
</style>
