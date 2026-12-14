<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watchEffect } from 'vue'
import { AlertCircle, Moon, Sun, X } from '@lucide/vue'
import { DefinitionError, parseDefinition, type FlowDefinition } from '@askflow/contracts'
import { language, t } from './i18n/index.ts'
import { theme, toggleTheme } from './theme.ts'
import BookStage from './questionnaire/BookStage.vue'
import FlowCover from './questionnaire/FlowCover.vue'
import Questionnaire from './questionnaire/Questionnaire.vue'
import SharedReview from './shared/SharedReview.vue'

const props = defineProps<{ initialFlow?: FlowDefinition }>()
const filePicker = useTemplateRef<HTMLInputElement>('filePicker')
const flow = shallowRef(props.initialFlow)
const revision = ref(0)
const reading = ref(false)
const error = shallowRef<Error>()
const dirty = ref(false)
const coverOpen = ref(false)

function closeCover() {
  coverOpen.value = false
}
language.value = props.initialFlow?.language ?? 'en'
watchEffect(() => {
  document.documentElement.lang = language.value
  document.title = `AskFlow · ${flow.value ? t.value.local : t.value.shared}`
})
const fileError = computed(() => {
  if (language.value === 'en') return error.value?.message
  if (!(error.value instanceof DefinitionError)) return t.value.loadFailed
  if (!error.value.fields) return t.value.invalidJson
  return `${t.value.invalidDefinition} ${error.value.fields.join(', ')}`
})

async function openFile() {
  const picker = filePicker.value
  const file = picker?.files?.[0]
  if (!picker || !file || reading.value) return
  picker.value = ''
  reading.value = true
  error.value = undefined
  try {
    const next = parseDefinition(await file.text())
    if (dirty.value && !window.confirm(t.value.discard)) return
    flow.value = next
    language.value = next.language
    revision.value++
    dirty.value = false
    coverOpen.value = false
    window.scrollTo(0, 0)
  } catch (reason) {
    error.value = reason instanceof Error ? reason : new Error('Check the file and try again.')
  } finally {
    reading.value = false
  }
}
</script>

<template>
  <header class="top-bar">
    <div class="container toolbar">
      <span class="brand">
        <svg class="brand-mark" viewBox="0 0 32 32" width="20" height="20" aria-hidden="true">
          <rect width="32" height="32" rx="4" fill="var(--mark-bg)" />
          <path
            d="M6.5 10H12L16.5 16"
            fill="none"
            stroke="var(--mark-ink)"
            stroke-width="2.5"
            stroke-opacity="0.46"
          />
          <path
            d="M6.5 22H12L16.5 16H21.5"
            fill="none"
            stroke="var(--mark-ink)"
            stroke-width="2.5"
          />
          <rect x="20.5" y="13.5" width="5" height="5" fill="var(--mark-ink)" />
        </svg>
        AskFlow
      </span>
      <div class="controls">
        <input
          v-if="flow"
          ref="filePicker"
          type="file"
          accept=".json,application/json"
          hidden
          @change="openFile"
        />
        <button
          v-if="flow"
          class="open-file"
          type="button"
          :aria-pressed="coverOpen"
          @click="coverOpen = !coverOpen"
        >
          {{ t.cover }}
        </button>
        <button
          v-if="flow"
          class="open-file"
          type="button"
          :disabled="reading"
          :aria-busy="reading"
          @click="filePicker?.click()"
        >
          {{ reading ? t.opening : t.openFile }}
        </button>
        <button
          class="theme-toggle"
          type="button"
          :aria-label="theme === 'dark' ? t.themeLight : t.themeDark"
          :title="theme === 'dark' ? t.themeLight : t.themeDark"
          @click="toggleTheme"
        >
          <Sun v-if="theme === 'dark'" :size="15" />
          <Moon v-else :size="15" />
        </button>
        <div class="lang-switch" role="group" :aria-label="t.switchLanguage">
          <button
            type="button"
            :class="{ active: language === 'en' }"
            aria-label="English"
            :aria-pressed="language === 'en'"
            lang="en"
            @click="language = 'en'"
          >
            EN
          </button>
          <button
            type="button"
            :class="{ active: language === 'zh-CN' }"
            aria-label="中文"
            :aria-pressed="language === 'zh-CN'"
            lang="zh-CN"
            @click="language = 'zh-CN'"
          >
            中
          </button>
        </div>
      </div>
    </div>
    <div v-if="error" class="container file-error" role="alert">
      <AlertCircle :size="16" />
      <div>
        <strong>{{ t.fileError }}</strong>
        <p>{{ fileError }}</p>
      </div>
      <button type="button" :aria-label="t.dismiss" @click="error = undefined">
        <X :size="16" />
      </button>
    </div>
  </header>
  <BookStage v-if="flow" :cover-open="coverOpen">
    <template #cover>
      <FlowCover :flow="flow">
        <button class="start-preview" type="button" @click="closeCover">
          {{ t.startPreview }}
        </button>
      </FlowCover>
    </template>
    <template #content>
      <Questionnaire :key="revision" :flow="flow" @edit="dirty = true" />
    </template>
  </BookStage>
  <SharedReview v-else />
</template>

<style scoped>
.top-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--bar-bg);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--line);
}
.toolbar,
.controls,
.file-error {
  display: flex;
  align-items: center;
}
.toolbar {
  min-height: var(--header-height);
  justify-content: space-between;
  gap: 1rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--ink);
}
.controls {
  gap: 0.75rem;
}
.open-file {
  min-height: 2.15rem;
  padding: 0 0.8rem;
  font-family: var(--font-detail);
  font-size: 0.75rem;
  letter-spacing: 0.06em;
  color: var(--body);
  border: 1px solid var(--control-line);
}
.open-file:hover:enabled {
  color: var(--ink);
  border-color: var(--field-line);
  background: var(--surface-hover);
}
.open-file:focus-visible {
  outline: 2px solid transparent;
  color: var(--ink);
  border-color: var(--focus-border);
  box-shadow: 0 0 0 3px var(--focus-ring);
}
.start-preview {
  min-height: 2.75rem;
  padding: 0.65rem 1.65rem;
  background: var(--action-bg);
  color: var(--action-ink);
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0.02em;
}
.start-preview:hover {
  background: var(--action-hover);
}
.start-preview:focus-visible {
  outline: 2px solid transparent;
  box-shadow:
    0 0 0 2px var(--focus-ring-offset),
    0 0 0 4px var(--focus-border);
}
.theme-toggle {
  width: 2.15rem;
  height: 2.15rem;
  color: var(--muted);
  border: 1px solid var(--line);
  border-radius: 9999px;
}
.theme-toggle:hover {
  color: var(--ink);
  border-color: var(--control-line);
}
.theme-toggle:focus-visible {
  outline: 2px solid transparent;
  color: var(--ink);
  border-color: var(--focus-border);
  box-shadow: 0 0 0 3px var(--focus-ring);
}
.lang-switch {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem;
  border: 1px solid var(--control-line);
  border-radius: 9999px;
  background: var(--pill-bg);
}
.lang-switch button {
  min-width: 2rem;
  height: 1.75rem;
  padding: 0 0.6rem;
  border-radius: 9999px;
  font-family: var(--font-detail);
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--muted);
}
.lang-switch button:hover:not(.active) {
  color: var(--ink);
}
.lang-switch button:focus-visible {
  position: relative;
  z-index: 1;
  outline: 2px solid transparent;
  color: var(--ink);
  box-shadow:
    inset 0 0 0 1.5px var(--focus-border),
    0 0 0 2px var(--focus-ring);
}
.lang-switch button.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-ink);
}
.lang-switch button.active:focus-visible {
  color: var(--pill-active-ink);
  box-shadow:
    0 0 0 2px var(--focus-ring-offset),
    0 0 0 4px var(--focus-border);
}
.file-error {
  align-items: start;
  gap: 0.65rem;
  color: var(--error);
  padding-block: 0.75rem;
  border-top: 1px solid var(--error-line);
}
.file-error p {
  max-height: 26vh;
  overflow-y: auto;
  margin: 0.2rem 0 0;
  white-space: pre-wrap;
  font-size: 0.85rem;
}
.file-error button {
  margin-left: auto;
  min-width: 2rem;
  min-height: 2rem;
}
.file-error button:hover {
  background: var(--error-wash);
}
.file-error button:focus-visible {
  outline: 2px solid transparent;
  box-shadow: 0 0 0 2px var(--focus-border);
}
@media (max-width: 32rem) {
  .brand {
    font-size: 1.15rem;
    gap: 0.45rem;
  }
  .brand-mark {
    width: 1.125rem;
    height: 1.125rem;
  }
  .controls {
    gap: 0.45rem;
  }
  .open-file {
    padding: 0 0.55rem;
    font-size: 0.7rem;
  }
  .lang-switch button {
    min-width: 1.8rem;
    padding: 0 0.48rem;
  }
}
</style>
