<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watchEffect } from 'vue'
import { AlertCircle, Eye, FolderOpen, X } from '@lucide/vue'
import { DefinitionError, parseDefinition, type FlowDefinition } from '@askflow/contracts'
import { alternate, alternateName, language, t } from './i18n/index.ts'
import Questionnaire from './questionnaire/Questionnaire.vue'
import SharedReview from './shared/SharedReview.vue'

const props = defineProps<{ initialFlow?: FlowDefinition; isExample: boolean }>()
const filePicker = useTemplateRef<HTMLInputElement>('filePicker')
const flow = shallowRef(props.initialFlow)
const revision = ref(0)
const reading = ref(false)
const error = shallowRef<Error>()
const dirty = ref(false)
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
        <img src="./mark.svg" width="32" height="32" alt="" />
        AskFlow
      </span>
      <span v-if="flow" class="mode"
        ><Eye :size="16" /> {{ t.local }} <small>{{ t.notSaved }}</small></span
      >
      <span v-else class="mode">{{ t.shared }}</span>
      <button
        class="language"
        type="button"
        :title="t.switchLanguage"
        :lang="alternate"
        @click="language = alternate"
      >
        {{ alternateName }}
      </button>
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
        :disabled="reading"
        :aria-busy="reading"
        @click="filePicker?.click()"
      >
        <FolderOpen :size="17" /> {{ reading ? t.opening : t.openFile }}
      </button>
    </div>
    <div v-if="error" class="container file-error" role="alert">
      <AlertCircle :size="19" />
      <div>
        <strong>{{ t.fileError }}</strong>
        <p>{{ fileError }}</p>
      </div>
      <button type="button" :aria-label="t.dismiss" @click="error = undefined">
        <X :size="18" />
      </button>
    </div>
  </header>
  <Questionnaire
    v-if="flow"
    :key="revision"
    :flow="flow"
    :is-example="isExample && revision === 0"
    @edit="dirty = true"
  />
  <SharedReview v-else />
</template>

<style scoped>
.top-bar {
  position: sticky;
  top: 0;
  z-index: 3;
  background: var(--paper);
  border-bottom: 1px solid var(--line);
}
.toolbar,
.brand,
.mode,
.file-error {
  display: flex;
  align-items: center;
}
.toolbar {
  min-height: var(--header-height);
  gap: 1.25rem;
}
.brand {
  gap: 0.5rem;
  font-size: 1.35rem;
  letter-spacing: -0.035em;
  font-weight: 750;
}
.mode small {
  display: none;
}
.mode {
  border-left: 1px solid var(--line);
  padding-left: 1.25rem;
  gap: 0.45rem;
  color: var(--muted);
  font-size: 0.875rem;
}
.language {
  margin-left: auto;
  color: var(--blue-dark);
  min-width: 2.75rem;
  min-height: 2.75rem;
}
.language:hover {
  text-decoration: underline;
}
.open-file {
  min-height: 2.75rem;
  padding: 0.6rem 0.95rem;
  color: var(--paper);
  background: var(--blue);
  border-radius: var(--radius-field);
}
.open-file:hover:enabled {
  background: var(--blue-dark);
}
.file-error {
  align-items: start;
  gap: 0.65rem;
  color: var(--error);
  padding-block: 0.8rem;
}
.file-error p {
  max-height: 26vh;
  overflow-y: auto;
  margin: 0.25rem 0 0;
  white-space: pre-wrap;
  font-size: 0.875rem;
}
.file-error button {
  margin-left: auto;
}
@media (max-width: 54rem) {
  .mode {
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.25;
    gap: 0.1rem;
  }
  .mode svg {
    display: none;
  }
  .mode small {
    display: block;
    font-size: 0.75rem;
  }
}
@media (max-width: 38rem) {
  .toolbar {
    gap: 0.6rem;
  }
  .brand {
    font-size: 1.125rem;
    gap: 0.25rem;
  }
  .brand img {
    width: 1.6rem;
  }
  .mode {
    padding-left: 0.6rem;
    font-size: 0.775rem;
  }
  .open-file {
    padding-inline: 0.7rem;
    font-size: 0.8rem;
  }
}
@media (max-width: 29rem) {
  .toolbar {
    gap: 0.45rem;
  }
  .mode:has(small) {
    font-size: 0;
    padding: 0;
    border: 0;
  }
  .mode small {
    font-size: 0.72rem;
  }
  .language {
    font-size: 0.8rem;
  }
  .open-file {
    padding-inline: 0.5rem;
  }
  .open-file svg {
    display: none;
  }
}
@media (max-width: 22rem) {
  .toolbar {
    gap: 0.35rem;
    white-space: nowrap;
  }
  .brand {
    font-size: 1rem;
  }
  .brand img {
    display: none;
  }
}
</style>
