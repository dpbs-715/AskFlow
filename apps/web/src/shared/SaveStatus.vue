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
  font-family: var(--font-detail);
  font-size: 0.74rem;
  letter-spacing: 0.03em;
  color: var(--accent);
  margin-top: 0.55rem;
}
small {
  color: var(--muted);
  font-size: 0.72rem;
}
.warning {
  color: var(--discuss);
}
button {
  min-height: 2.25rem;
  color: var(--accent);
  margin-right: 1rem;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
</style>
