<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { gsap } from 'gsap'
import { Check, ChevronDown, Lock, MessageCircle } from '@lucide/vue'
import { t } from '../i18n/index.ts'
import { prefersReducedMotion, pulseElement } from '../motion.ts'
import type { Entry, Worksheet } from './worksheet.ts'

const MOBILE_QUERY = '(max-width: 54rem)'
const DESKTOP_QUERY = '(min-width: 54.001rem)'
const DISCLOSURE_CLEAR_PROPS = 'height,opacity,overflow,transform,display'

const { sections, shared } = defineProps<{ sections: Worksheet; shared: boolean }>()
const asideRef = useTemplateRef<HTMLElement>('aside')
const indexRef = useTemplateRef<HTMLElement>('index')
const progressFillRef = useTemplateRef<HTMLElement>('progressFill')
const expanded = ref(false)
const entries = sections.flatMap((section) => section.entries)
const answered = computed(() => entries.filter((entry) => entry.counted).length)
const flagged = computed(() => entries.filter((entry) => entry.flagged).length)
const confirmed = computed(() => entries.filter((entry) => entry.confirmed).length)
const ratio = computed(() => (entries.length ? answered.value / entries.length : 0))
const entryStates = computed(() =>
  entries.map((entry) => ({
    number: entry.number,
    status: entry.flagged ? 'discussing' : entry.counted ? 'answered' : 'idle',
  })),
)

let ctx: gsap.Context | null = null
let mm: gsap.MatchMedia | null = null
let disclosureTween: gsap.core.Tween | null = null
let progressTween: gsap.core.Tween | null = null
let disclosureToken = 0

function clearDisclosure(el: HTMLElement) {
  disclosureTween?.kill()
  disclosureTween = null
  gsap.set(el, { clearProps: DISCLOSURE_CLEAR_PROPS })
}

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

watch(ratio, (next) => {
  const fill = progressFillRef.value
  if (!fill) return
  progressTween?.kill()
  if (prefersReducedMotion()) {
    gsap.set(fill, { scaleX: next })
    return
  }
  progressTween = gsap.to(fill, {
    scaleX: next,
    duration: 0.36,
    ease: 'power3.out',
    overwrite: 'auto',
  })
})

watch(entryStates, (next, prev) => {
  const root = asideRef.value
  if (!root || prefersReducedMotion()) return
  for (let i = 0; i < next.length; i++) {
    const current = next[i]
    const before = prev?.[i]
    if (!current || !before || current.status === before.status || current.status === 'idle') {
      continue
    }
    const tile = root.querySelector<HTMLElement>(`a[href="#question-${current.number}"]`)
    if (!tile) continue
    if (ctx) {
      ctx.add(() => {
        pulseElement(tile, { scale: 0.93, duration: 0.24 })
      })
    } else {
      pulseElement(tile, { scale: 0.93, duration: 0.24 })
    }
  }
})

watch(expanded, async (open) => {
  const token = ++disclosureToken
  const el = indexRef.value
  if (!el) return

  const isMobile = typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  if (!isMobile || prefersReducedMotion()) {
    clearDisclosure(el)
    return
  }

  if (open) {
    disclosureTween?.kill()
    await nextTick()
    if (token !== disclosureToken || !expanded.value || !indexRef.value) return
    gsap.set(el, { clearProps: DISCLOSURE_CLEAR_PROPS })
    const targetHeight = el.offsetHeight
    disclosureTween = gsap.fromTo(
      el,
      { height: 0, opacity: 0, y: -4, overflow: 'hidden' },
      {
        height: targetHeight,
        opacity: 1,
        y: 0,
        duration: 0.24,
        ease: 'power3.out',
        clearProps: DISCLOSURE_CLEAR_PROPS,
        onComplete: () => {
          disclosureTween = null
        },
      },
    )
    return
  }

  disclosureTween?.kill()
  const currentHeight = el.offsetHeight
  if (currentHeight <= 0) {
    clearDisclosure(el)
    return
  }
  disclosureTween = gsap.fromTo(
    el,
    { display: 'block', height: currentHeight, opacity: 1, y: 0, overflow: 'hidden' },
    {
      height: 0,
      opacity: 0,
      y: -4,
      duration: 0.18,
      ease: 'power2.out',
      onComplete: () => {
        disclosureTween = null
        if (indexRef.value) gsap.set(indexRef.value, { clearProps: DISCLOSURE_CLEAR_PROPS })
      },
    },
  )
})

onMounted(() => {
  if (asideRef.value) ctx = gsap.context(() => {}, asideRef.value)
  if (progressFillRef.value) gsap.set(progressFillRef.value, { scaleX: ratio.value })
  mm = gsap.matchMedia()
  mm.add(DESKTOP_QUERY, () => {
    if (indexRef.value) clearDisclosure(indexRef.value)
  })
})

onUnmounted(() => {
  disclosureToken++
  disclosureTween?.kill()
  progressTween?.kill()
  ctx?.revert()
  mm?.revert()
})
</script>

<template>
  <aside ref="aside" @keydown.esc="expanded = false">
    <button
      class="toggle"
      type="button"
      aria-controls="index"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="toggle-title">{{ t.sections }}</span>
      <ChevronDown :size="14" class="chevron" />
      <span class="toggle-count">{{ answered }} / {{ entries.length }}</span>
    </button>
    <div id="index" ref="index" :class="{ expanded }">
      <div class="progress" aria-live="polite">
        <div class="pair">
          <span class="ratio"
            ><b>{{ answered }}</b> / {{ entries.length }}</span
          >
          <span v-if="flagged" class="flag-count">{{ flagged }} {{ t.discussing }}</span>
          <span v-else-if="shared && confirmed" class="confirm-count"
            >{{ confirmed }} {{ t.confirmed }}</span
          >
        </div>
        <div class="progress-track">
          <progress :max="entries.length" :value="answered" :aria-label="t.questionsAnswered" />
          <span ref="progressFill" class="progress-fill" aria-hidden="true" />
        </div>
      </div>
      <nav :aria-label="t.sections">
        <div v-for="(section, index) in sections" :key="section.id" class="group">
          <a class="pair section-link" :href="`#section-${index}`" @click="expanded = false">
            <span>{{ section.title }}</span>
            <span class="count"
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
              <Lock v-if="entry.confirmed" :size="11" />
              <MessageCircle v-else-if="entry.flagged" :size="11" />
              <Check v-else-if="entry.counted" :size="12" />
            </a>
          </div>
        </div>
      </nav>
    </div>
  </aside>
</template>

<style scoped>
aside {
  position: sticky;
  top: var(--sticky-offset);
  max-height: calc(100dvh - var(--sticky-offset) - 1.5rem);
  overflow: auto;
  font-variant-numeric: tabular-nums;
}
#index {
  padding: 3px 0.25rem 3px 3px;
}
.toggle {
  display: none;
}
.pair {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
}
.ratio {
  font-family: var(--font-detail);
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  color: var(--muted);
}
.ratio b {
  font-weight: 500;
  color: var(--accent);
}
.flag-count,
.confirm-count {
  font-family: var(--font-detail);
  font-size: 0.7rem;
  letter-spacing: 0.04em;
}
.flag-count {
  color: var(--discuss);
}
.confirm-count {
  color: var(--muted);
}
.progress-track {
  position: relative;
  width: 100%;
  height: 2px;
  background: var(--line);
  margin: 0.7rem 0 1.75rem;
  overflow: hidden;
}
progress {
  appearance: none;
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  margin: 0;
  background: transparent;
}
progress::-webkit-progress-bar,
progress::-webkit-progress-value,
progress::-moz-progress-bar {
  background: transparent;
}
.progress-fill {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  background: var(--accent);
  transform-origin: left center;
  transform: scaleX(0);
  pointer-events: none;
}
.group + .group {
  margin-top: 1.75rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--line);
}
a {
  text-decoration: none;
}
.section-link {
  color: var(--body);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.4;
}
.section-link:hover {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.count {
  font-family: var(--font-detail);
  font-size: 0.72rem;
  color: var(--muted);
  white-space: nowrap;
}
.numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.8rem;
}
.numbers a {
  display: inline-flex;
  gap: 0.22rem;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  height: 2.05rem;
  padding: 0 0.4rem;
  font-family: var(--font-detail);
  font-size: 0.76rem;
  letter-spacing: 0.04em;
  color: var(--muted);
  background: transparent;
  border: 1px solid var(--control-line);
}
.numbers a.answered {
  background: var(--accent-wash);
  border-color: var(--accent-line);
  color: var(--accent);
}
.numbers a.discussing {
  background: var(--discuss-wash);
  border-color: var(--discuss-line);
  color: var(--discuss);
}
.numbers a:hover {
  color: var(--ink);
  border-color: var(--field-line);
}
.numbers a.answered:hover {
  color: var(--accent);
  border-color: var(--accent);
}
.numbers a.discussing:hover {
  color: var(--discuss);
  border-color: var(--discuss);
}
.numbers a:focus-visible {
  position: relative;
  z-index: 1;
  outline: 2px solid transparent;
  color: var(--ink);
  border-color: var(--focus-border);
  box-shadow: 0 0 0 3px var(--focus-ring);
}
.numbers a.answered:focus-visible {
  color: var(--accent);
}
.numbers a.discussing:focus-visible {
  color: var(--discuss);
}
@media (max-width: 54rem) {
  aside {
    top: var(--header-height);
    z-index: 2;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 3rem;
    width: 100%;
    color: var(--body);
  }
  .toggle-title {
    font-size: 0.85rem;
    font-weight: 500;
  }
  .chevron {
    color: var(--muted);
    transition: transform 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .toggle:focus-visible {
    outline: 2px solid transparent;
    box-shadow: inset 0 0 0 2px var(--focus-border);
  }
  .toggle-count {
    margin-left: auto;
    font-family: var(--font-detail);
    font-size: 0.76rem;
    color: var(--accent);
  }
  .toggle[aria-expanded='true'] .chevron {
    transform: rotate(180deg);
  }
  #index {
    display: none;
    padding: 0.75rem 3px 1.4rem;
  }
  #index.expanded {
    display: block;
  }
  .numbers a {
    min-height: 2.5rem;
    min-width: 3rem;
  }
}
</style>
