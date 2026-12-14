<script setup lang="ts">
import { language, t } from '../i18n/index.ts'
import type { AnswerSync } from './answer-sync.ts'

const { sync } = defineProps<{ sync: AnswerSync }>()
</script>

<template>
  <div
    v-if="sync.phase !== 'idle' || sync.accepted.updatedAt"
    class="save-status"
    aria-live="polite"
  >
    <div v-if="sync.phase !== 'idle'" :class="{ warning: sync.dirty && !sync.busy }" role="status">
      {{ t[sync.phase] }}
    </div>
    <small v-if="sync.accepted.updatedAt"
      >{{ t.lastEdit }} {{ sync.accepted.updatedBy }} ·
      {{ new Date(sync.accepted.updatedAt).toLocaleString(language) }}</small
    >
    <button
      v-if="sync.phase === 'failed' || sync.phase === 'rateLimited'"
      type="button"
      @click="sync.retry"
    >
      {{ t.retry }}
    </button>
  </div>
</template>

<style scoped>
.save-status {
  font-size: 0.9rem;
  color: var(--blue-dark);
  margin-block: 0.5rem;
}
small {
  color: var(--muted);
  font-size: 0.82rem;
}
.warning {
  color: var(--amber);
}
button {
  min-height: 2.75rem;
  color: var(--blue-dark);
  margin-right: 1rem;
  text-decoration: underline;
  text-underline-offset: 0.2rem;
}
</style>
