<script setup lang="ts">
import { computed, onMounted, onUnmounted, useId, useTemplateRef } from 'vue'
import { gsap } from 'gsap'
import { t } from '../i18n/index.ts'
import { createRevealHooks, pulseElement } from '../motion.ts'
import { inputLimits, type Answer, type ChoiceQuestion } from '@askflow/contracts'
import { optionBucket, type ChoiceBucket, type ChoiceStats } from './choice-stats.ts'

const { question, stats } = defineProps<{
  question: ChoiceQuestion
  stats?: ChoiceStats
}>()
const answer = defineModel<Answer>({ required: true })
const name = useId()
const choicesRoot = useTemplateRef<HTMLElement>('choicesRoot')
const reveal = createRevealHooks()
let ctx: gsap.Context | null = null

const inputType = computed(() => (question.type === 'single' ? 'radio' : 'checkbox'))
const selected = computed(() =>
  'selectedOptionIds' in answer.value ? answer.value.selectedOptionIds : [],
)
const hasStats = computed(() => !!stats && stats.total > 0)

function bucketFor(optionId: string): ChoiceBucket {
  return optionBucket(stats, optionId)
}

function formatNames(bucket: ChoiceBucket): string {
  const names = bucket.voters.map((voter) => voter.name)
  if (names.length <= 2) return names.join(' · ')
  return `${names[0]} · ${names[1]} +${names.length - 2}`
}

function formatCount(bucket: ChoiceBucket): string {
  if (!stats || stats.total <= 1 || question.type !== 'single') return String(bucket.count)
  return `${bucket.count} · ${Math.round(bucket.ratio * 100)}%`
}

function statTitle(bucket: ChoiceBucket): string {
  const names = bucket.voters.map((voter) => voter.name).join(', ')
  const pct = Math.round(bucket.ratio * 100)
  return `${names} (${bucket.count} / ${stats?.total ?? bucket.count} · ${pct}%)`
}

function hasDiscussing(bucket: ChoiceBucket): boolean {
  return bucket.voters.some((voter) => voter.discussing)
}

function settleChoice(event: Event) {
  const input = event.currentTarget
  if (!(input instanceof HTMLElement)) return
  const label = input.closest<HTMLElement>('.choice')
  if (!label) return
  if (ctx) {
    ctx.add(() => {
      pulseElement(label, { scale: 0.992, duration: 0.2 })
    })
  } else {
    pulseElement(label, { scale: 0.992, duration: 0.2 })
  }
}

function select(id: string, event: Event) {
  const isSelecting = question.type === 'single' || !selected.value.includes(id)
  const ids =
    question.type === 'single'
      ? [id]
      : selected.value.includes(id)
        ? selected.value.filter((optionId) => optionId !== id)
        : [...selected.value, id]
  answer.value = { selectedOptionIds: ids, note: answer.value.note }
  if (isSelecting) settleChoice(event)
}

function toggleCustom(event: Event) {
  const openingCustom = !('customAnswer' in answer.value)
  answer.value = openingCustom
    ? { customAnswer: '', note: answer.value.note }
    : { selectedOptionIds: [], note: answer.value.note }
  if (openingCustom) settleChoice(event)
}

const customAnswer = computed({
  get: () => ('customAnswer' in answer.value ? answer.value.customAnswer : ''),
  set: (text: string) => {
    answer.value = { customAnswer: text, note: answer.value.note }
  },
})

onMounted(() => {
  if (choicesRoot.value) ctx = gsap.context(() => {}, choicesRoot.value)
})

onUnmounted(() => {
  ctx?.revert()
  reveal.cleanup()
})
</script>

<template>
  <div ref="choicesRoot" class="choices">
    <label v-for="option in question.options" :key="option.id" class="choice">
      <span
        v-if="hasStats && bucketFor(option.id).count > 0"
        class="choice-fill"
        :style="{ '--ratio': bucketFor(option.id).ratio }"
        aria-hidden="true"
      />
      <input
        :type="inputType"
        :name="name"
        :value="option.id"
        :checked="selected.includes(option.id)"
        @change="select(option.id, $event)"
      />
      <span class="choice-main">
        <span class="choice-body">
          <span class="choice-title">{{ option.label }}</span>
          <small v-if="option.description">{{ option.description }}</small>
        </span>
        <span
          v-if="
            question.recommendation?.optionIds.includes(option.id) ||
            (hasStats && bucketFor(option.id).count > 0)
          "
          class="choice-meta"
        >
          <span v-if="question.recommendation?.optionIds.includes(option.id)" class="recommended">
            <span class="rec-dot" aria-hidden="true" />{{ t.recommended }}
          </span>
          <span
            v-if="hasStats && bucketFor(option.id).count > 0"
            class="choice-stat"
            :title="statTitle(bucketFor(option.id))"
          >
            <span v-if="hasDiscussing(bucketFor(option.id))" class="stat-dot" aria-hidden="true" />
            <span class="stat-names">{{ formatNames(bucketFor(option.id)) }}</span>
            <span class="stat-count">{{ formatCount(bucketFor(option.id)) }}</span>
          </span>
        </span>
      </span>
    </label>
    <template v-if="question.allowCustomAnswer">
      <label class="choice">
        <span
          v-if="hasStats && stats!.custom.count > 0"
          class="choice-fill"
          :style="{ '--ratio': stats!.custom.ratio }"
          aria-hidden="true"
        />
        <input
          :type="inputType"
          :name="name"
          :checked="'customAnswer' in answer"
          @change="toggleCustom($event)"
        />
        <span class="choice-main">
          <span class="choice-body">{{ t.other }}</span>
          <span
            v-if="hasStats && stats!.custom.count > 0"
            class="choice-stat"
            :title="statTitle(stats!.custom)"
          >
            <span v-if="hasDiscussing(stats!.custom)" class="stat-dot" aria-hidden="true" />
            <span class="stat-names">{{ formatNames(stats!.custom) }}</span>
            <span class="stat-count">{{ formatCount(stats!.custom) }}</span>
          </span>
        </span>
      </label>
      <Transition
        :css="false"
        @enter="reveal.onEnter"
        @enter-cancelled="reveal.onCancel"
        @leave="reveal.onLeave"
        @leave-cancelled="reveal.onCancel"
      >
        <textarea
          v-if="'customAnswer' in answer"
          v-model="customAnswer"
          :placeholder="t.alternativeHint"
          :aria-label="t.alternative"
          :maxlength="inputLimits.answer"
        />
      </Transition>
    </template>
  </div>
  <p v-if="question.recommendation" class="reason">
    <strong>{{ t.reason }}</strong> {{ question.recommendation.reason }}
  </p>
</template>

<style scoped>
.choices {
  display: grid;
  gap: 0.55rem;
}
.choice {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--line);
  background: transparent;
  cursor: pointer;
  font-size: 0.94rem;
  font-weight: 450;
  line-height: 1.5;
  color: var(--ink);
}
.choice-fill {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--stat-bar);
  transform-origin: left center;
  transform: scaleX(var(--ratio, 0));
  pointer-events: none;
}
.choice:has(input:checked) .choice-fill {
  background: var(--stat-bar-checked);
}
@media (prefers-reduced-motion: no-preference) {
  .choice-fill {
    transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  }
}
.choice:hover {
  border-color: var(--control-line);
  background: var(--surface-hover);
}
.choice:has(input:checked) {
  border-color: var(--accent-line);
  background: var(--accent-wash);
}
.choice:has(input:checked):hover {
  border-color: var(--accent);
}
.choice:has(input:focus-visible) {
  position: relative;
  z-index: 1;
  border-color: var(--focus-border);
  background: var(--focus-surface);
  box-shadow: 0 0 0 3px var(--focus-ring);
}
.choice:has(input:checked):has(input:focus-visible) {
  background: var(--accent-wash);
}
.choice input {
  position: relative;
  z-index: 1;
  appearance: none;
  margin: 0.24rem 0 0;
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
  cursor: pointer;
  border: 1px solid var(--field-line);
  background: transparent;
  display: grid;
  place-content: center;
}
.choice input[type='radio'] {
  border-radius: 9999px;
}
.choice input[type='radio']::before {
  content: '';
  width: 0.44rem;
  height: 0.44rem;
  border-radius: 9999px;
  background: var(--accent);
  transform: scale(0);
  transition: transform 0.12s cubic-bezier(0.4, 0, 0.2, 1);
}
.choice input[type='radio']:checked {
  border-color: var(--accent);
}
.choice input[type='radio']:checked::before {
  transform: scale(1);
}
.choice input[type='checkbox'] {
  border-radius: 0;
}
.choice input[type='checkbox']::before {
  content: '';
  width: 0.5rem;
  height: 0.28rem;
  border-left: 1.5px solid var(--accent-ink);
  border-bottom: 1.5px solid var(--accent-ink);
  transform: translateY(-1px) rotate(-45deg) scale(0);
  transition: transform 0.12s cubic-bezier(0.4, 0, 0.2, 1);
}
.choice input[type='checkbox']:checked {
  border-color: var(--accent);
  background: var(--accent);
}
.choice input[type='checkbox']:checked::before {
  transform: translateY(-1px) rotate(-45deg) scale(1);
}
.choice input:focus-visible {
  outline: 2px solid transparent;
  outline-offset: 0;
  border-color: var(--focus-border);
}
.choice input:disabled {
  cursor: default;
  opacity: 0.55;
}
.choice-main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.45rem 1.15rem;
}
.choice-body {
  flex: 1 1 17rem;
  min-width: 0;
}
.choice-title {
  display: block;
  text-wrap: pretty;
}
.choice small {
  display: block;
  font-size: 0.85rem;
  font-weight: 400;
  color: var(--muted);
  margin-top: 0.25rem;
  line-height: 1.55;
}
.choice-meta {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  white-space: nowrap;
}
.choice-stat {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  font-weight: 400;
  line-height: 1.4;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.stat-dot {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background: var(--discuss);
  flex-shrink: 0;
}
.stat-names {
  font-family: var(--font-body);
  font-size: 0.76rem;
  color: var(--body);
  max-width: 9.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat-count {
  padding: 0.05rem 0.4rem;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--muted);
  font-size: 0.7rem;
  letter-spacing: 0.03em;
}
.recommended {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: var(--font-detail);
  color: var(--recommend);
  background: var(--recommend-wash);
  padding: 0.1rem 0.48rem;
  font-size: 0.7rem;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
.rec-dot {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background: var(--recommend);
  flex-shrink: 0;
}
.reason {
  color: var(--muted);
  margin-top: 0.9rem;
  font-size: 0.84rem;
  line-height: 1.65;
}
.reason strong {
  color: var(--recommend);
  font-weight: 500;
}
@media (max-width: 38rem) {
  .choice {
    padding: 0.8rem 0.85rem;
    gap: 0.7rem;
  }
  .choice-main {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.45rem;
  }
  .choice-body {
    flex: 0 1 auto;
    width: 100%;
  }
  .choice-meta {
    flex-wrap: wrap;
    gap: 0.4rem 0.65rem;
  }
  .stat-names {
    max-width: 13rem;
  }
}
</style>
