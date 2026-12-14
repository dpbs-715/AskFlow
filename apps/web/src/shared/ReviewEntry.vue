<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, useTemplateRef } from 'vue'
import { shareIdSchema } from '@askflow/contracts'
import { t } from '../i18n/index.ts'
import { animateEntrance } from '../motion.ts'

export type EntryFailure = 'invalidLink' | 'loadFailed' | 'rateLimited'

const props = defineProps<{
  hasPath: boolean
  failure?: EntryFailure
  canRetry?: boolean
}>()

const emit = defineEmits<{
  retry: []
  'update:failure': [value: EntryFailure | undefined]
}>()

const entryRoot = useTemplateRef<HTMLElement>('entryRoot')
const inputId = useId()
const link = ref('')
const linkRejected = ref(false)
let entrance: ReturnType<typeof animateEntrance> = null

const isPathFailure = computed(() => props.hasPath && !!props.failure)

const rail = computed(() => {
  if (props.hasPath && props.failure === 'invalidLink') {
    return { code: '404', label: t.value.notFoundTag, tone: 'error' as const }
  }
  if (props.hasPath && props.failure === 'rateLimited') {
    return { code: '429', label: t.value.rateLimitedTag, tone: 'discuss' as const }
  }
  if (props.hasPath && props.failure === 'loadFailed') {
    return { code: '', label: t.value.loadFailedTag, tone: 'error' as const }
  }
  return { code: '', label: t.value.entryTag, tone: 'accent' as const }
})

const heading = computed(() => {
  if (props.hasPath && props.failure === 'invalidLink') return t.value.notFoundTitle
  if (props.hasPath && props.failure === 'rateLimited') return t.value.rateLimitedTitle
  if (props.hasPath && props.failure === 'loadFailed') return t.value.loadFailedTitle
  return t.value.openReview
})

function clearInputError() {
  linkRejected.value = false
  if (!props.hasPath && props.failure) emit('update:failure', undefined)
}

function openLink() {
  try {
    const url = new URL(link.value.trim(), location.origin)
    const shareId = shareIdSchema.parse(url.pathname.slice(1))
    if (url.origin !== location.origin) throw new Error('Different origin')
    location.assign(`/${shareId}`)
  } catch {
    if (props.hasPath) linkRejected.value = true
    else emit('update:failure', 'invalidLink')
  }
}

onMounted(() => {
  entrance = animateEntrance(entryRoot.value, '.entry-reveal', {
    y: 12,
    duration: 0.42,
    stagger: 0.055,
    ease: 'power3.out',
  })
})

onUnmounted(() => {
  entrance?.revert()
})
</script>

<template>
  <main ref="entryRoot" class="entry-sheet">
    <div class="container entry-grid">
      <aside class="entry-rail entry-reveal" aria-hidden="true">
        <div class="rail-status" :class="`is-${rail.tone}`">
          <span class="rail-dot" />
          <span v-if="rail.code" class="rail-code">{{ rail.code }}</span>
          <span class="rail-label">{{ rail.label }}</span>
        </div>
      </aside>

      <div class="entry-main">
        <h1 class="entry-reveal">{{ heading }}</h1>

        <p v-if="isPathFailure && failure" class="entry-lead entry-reveal" role="alert">
          {{ t[failure] }}
        </p>

        <div class="entry-divider entry-reveal" aria-hidden="true" />

        <div class="entry-actions entry-reveal">
          <form v-if="!hasPath" class="entry-form" @submit.prevent="openLink">
            <div class="input-row">
              <input
                v-model="link"
                :aria-label="t.shareLink"
                :placeholder="t.shareLink"
                autocomplete="off"
                spellcheck="false"
                required
                @input="clearInputError"
              />
              <button class="primary-btn" type="submit" :disabled="!link.trim()">
                {{ t.open }}
              </button>
            </div>
            <p v-if="failure" class="field-error" role="alert">{{ t[failure] }}</p>
          </form>

          <form v-else-if="failure === 'invalidLink'" class="entry-form" @submit.prevent="openLink">
            <label class="form-label" :for="inputId">{{ t.openAnother }}</label>
            <div class="input-row">
              <input
                :id="inputId"
                v-model="link"
                :placeholder="t.shareLink"
                autocomplete="off"
                spellcheck="false"
                required
                @input="clearInputError"
              />
              <button class="primary-btn" type="submit" :disabled="!link.trim()">
                {{ t.open }}
              </button>
            </div>
            <p v-if="linkRejected" class="field-error">{{ t.invalidLinkInput }}</p>
          </form>

          <div v-else class="retry-row">
            <button v-if="canRetry" class="primary-btn" type="button" @click="emit('retry')">
              {{ t.retry }}
            </button>
            <a class="ghost-link" href="/">{{ t.backHome }}</a>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.entry-sheet {
  width: 100%;
  min-height: calc(100dvh - var(--header-height));
  background: var(--cover-bg);
}
.entry-grid {
  display: grid;
  grid-template-columns: 13.5rem minmax(0, 42rem);
  justify-content: space-between;
  gap: 4rem;
  align-items: start;
  padding-block: clamp(4.5rem, 14vh, 9rem) clamp(3rem, 7vh, 5.5rem);
}
.entry-rail {
  padding-top: 0.75rem;
}
.rail-status {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  font-variant-numeric: tabular-nums;
}
.rail-dot {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  flex-shrink: 0;
  background: var(--accent);
}
.rail-status.is-error .rail-dot {
  background: var(--error);
}
.rail-status.is-discuss .rail-dot {
  background: var(--discuss);
}
.rail-code {
  color: var(--ink);
  font-weight: 500;
}
.rail-label {
  text-transform: uppercase;
  color: var(--muted);
}
h1 {
  font-size: clamp(2.15rem, 4.2vw, 3.25rem);
  line-height: 1.12;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.entry-lead {
  margin-top: 1.35rem;
  max-width: 34rem;
  font-size: 0.96rem;
  line-height: 1.7;
  color: var(--body);
}
.entry-divider {
  margin-block: clamp(2rem, 4.5vh, 2.75rem) clamp(1.6rem, 3.5vh, 2.25rem);
  height: 1px;
  background: var(--line);
}
.entry-form {
  max-width: 34rem;
}
.form-label {
  display: block;
  margin-bottom: 0.75rem;
  font-family: var(--font-detail);
  font-size: 0.74rem;
  letter-spacing: 0.08em;
  color: var(--muted);
}
.input-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}
input {
  min-width: 0;
  flex: 1 1 14rem;
  min-height: 2.75rem;
  border: 1px solid var(--control-line);
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  font-size: 0.94rem;
  padding: 0.62rem 0.85rem;
}
input:hover {
  border-color: var(--field-line);
}
input::placeholder {
  color: var(--muted);
}
.primary-btn {
  min-height: 2.75rem;
  background: var(--action-bg);
  color: var(--action-ink);
  border-radius: 0;
  padding: 0.6rem 1.35rem;
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0.02em;
}
.primary-btn:hover:enabled {
  background: var(--action-hover);
}
.primary-btn:focus-visible {
  outline: 2px solid transparent;
  box-shadow:
    0 0 0 2px var(--focus-ring-offset),
    0 0 0 4px var(--focus-border);
}
.retry-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.85rem 1.5rem;
}
.ghost-link {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  font-size: 0.84rem;
  font-weight: 450;
  color: var(--muted);
  text-decoration: none;
}
.ghost-link:hover {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.ghost-link:focus-visible {
  outline: 2px solid transparent;
  color: var(--ink);
  box-shadow:
    0 0 0 2px var(--focus-ring-offset),
    0 0 0 4px var(--focus-border);
}
.field-error {
  margin-top: 0.85rem;
  font-size: 0.86rem;
  line-height: 1.55;
  color: var(--error);
}
@media (max-width: 65rem) {
  .entry-grid {
    grid-template-columns: 12.5rem minmax(0, 1fr);
    gap: 2.5rem;
  }
}
@media (max-width: 54rem) {
  .entry-grid {
    display: block;
    padding-block: clamp(2.5rem, 8vh, 4.5rem) 3.5rem;
  }
  .entry-rail {
    padding-top: 0;
    margin-bottom: 1.4rem;
  }
  h1 {
    font-size: clamp(1.9rem, 7.6vw, 2.4rem);
    line-height: 1.15;
  }
  .entry-lead {
    margin-top: 1.05rem;
  }
  .entry-divider {
    margin-block: 1.65rem 1.45rem;
  }
}
@media (max-width: 32rem) {
  .input-row {
    flex-direction: column;
  }
  .input-row input {
    flex: 0 0 auto;
    width: 100%;
  }
  .primary-btn {
    width: 100%;
  }
}
</style>
