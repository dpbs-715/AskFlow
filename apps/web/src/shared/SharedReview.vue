<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { inputLimits, nicknameSchema, shareIdSchema, type PublicFlow } from '@askflow/contracts'
import { ApiError, publicClient } from '@askflow/client/public'
import { language, t } from '../i18n/index.ts'
import Questionnaire from '../questionnaire/Questionnaire.vue'

const path = location.pathname.slice(1)
const client = shareIdSchema.safeParse(path).success ? publicClient(path) : null
const flow = shallowRef<PublicFlow>()
const loading = ref(false)
const failure = ref<'invalidLink' | 'loadFailed' | 'rateLimited'>()
const link = ref('')
const name = ref('')
const joining = ref(false)
const joinFailure = ref<
  'joinFailed' | 'cookiesRequired' | 'invalidLink' | 'closed' | 'rateLimited'
>()

async function load() {
  if (loading.value || !client) return
  loading.value = true
  failure.value = undefined
  try {
    flow.value = await client.read()
    language.value = flow.value.definition.language
  } catch (error) {
    const code = error instanceof ApiError ? error.failure.code : null
    failure.value =
      code === 'not_found' ? 'invalidLink' : code === 'rate_limited' ? 'rateLimited' : 'loadFailed'
  } finally {
    loading.value = false
  }
}

function openLink() {
  try {
    const url = new URL(link.value.trim(), location.origin)
    const shareId = shareIdSchema.parse(url.pathname.slice(1))
    if (url.origin !== location.origin) throw new Error('Different origin')
    location.assign(`/${shareId}`)
  } catch {
    failure.value = 'invalidLink'
  }
}

async function join() {
  if (!client || joining.value || flow.value?.participant || flow.value?.status !== 'open') return
  const result = nicknameSchema.safeParse(name.value)
  if (!result.success) return
  joining.value = true
  joinFailure.value = undefined
  try {
    const participant = await client.join(result.data)
    // Verify that the browser kept the cookie before enabling any edits.
    const review = await client.read()
    if (review.participant?.id !== participant.id) {
      joinFailure.value = 'cookiesRequired'
      return
    }
    flow.value = review
  } catch (error) {
    const code = error instanceof ApiError ? error.failure.code : null
    if (code === 'not_found') joinFailure.value = 'invalidLink'
    else if (code === 'closed') joinFailure.value = 'closed'
    else if (code === 'rate_limited') joinFailure.value = 'rateLimited'
    else joinFailure.value = 'joinFailed'
  } finally {
    joining.value = false
  }
}

onMounted(() => {
  if (client) void load()
  else if (path) failure.value = 'invalidLink'
})
</script>

<template>
  <Questionnaire
    v-if="flow && client"
    :key="flow.participant?.id ?? 'guest'"
    :flow="flow.definition"
    :shared="{ flow, client }"
  >
    <p v-if="flow.status === 'closed'" class="read-only">{{ t.closed }}</p>
    <p v-else-if="flow.participant" class="joined">
      <span class="joined-label">{{ t.nickname }}</span>
      <strong>{{ flow.participant.nickname }}</strong>
    </p>
    <form v-else class="join-form" @submit.prevent="join">
      <div class="input-row">
        <input
          v-model="name"
          :aria-label="t.nickname"
          :placeholder="t.nickname"
          autocomplete="nickname"
          :maxlength="inputLimits.nickname"
          :disabled="joining"
          required
        />
        <button type="submit" :disabled="joining || !name.trim()" :aria-busy="joining">
          {{ joining ? t.joining : t.join }}
        </button>
      </div>
      <p v-if="joinFailure" role="alert">{{ t[joinFailure] }}</p>
    </form>
  </Questionnaire>
  <main v-else class="container entry-page">
    <form v-if="!path" @submit.prevent="openLink">
      <h1>{{ t.openReview }}</h1>
      <div class="input-row">
        <input v-model="link" :aria-label="t.shareLink" :placeholder="t.shareLink" required />
        <button type="submit" :disabled="!link.trim()">{{ t.open }}</button>
      </div>
    </form>
    <p v-if="loading" class="loading" role="status">{{ t.loading }}</p>
    <p v-if="failure" role="alert">{{ t[failure] }}</p>
    <button v-if="failure && client && failure !== 'invalidLink'" type="button" @click="load">
      {{ t.retry }}
    </button>
  </main>
</template>

<style scoped>
.entry-page {
  max-width: 34rem;
  padding-block: 16vh 6rem;
}
h1 {
  font-size: clamp(1.85rem, 3.2vw, 2.35rem);
  line-height: 1.2;
  color: var(--ink);
  margin-bottom: 1.5rem;
}
.join-form,
.joined,
.read-only {
  margin-top: 1.5rem;
}
.joined {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  font-size: 0.875rem;
  color: var(--body);
}
.joined-label {
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--muted);
}
.joined strong {
  font-weight: 500;
  color: var(--ink);
}
.read-only {
  font-size: 0.875rem;
  color: var(--discuss);
}
.loading {
  color: var(--muted);
  font-size: 0.9rem;
}
.input-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}
input {
  min-width: 0;
  flex: 1 1 12rem;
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
button {
  min-height: 2.65rem;
  background: var(--action-bg);
  color: var(--action-ink);
  border-radius: 0;
  padding: 0.6rem 1.2rem;
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0.02em;
}
button:hover:enabled {
  background: var(--action-hover);
}
button:focus-visible {
  outline: 2px solid transparent;
  box-shadow:
    0 0 0 2px var(--focus-ring-offset),
    0 0 0 4px var(--focus-border);
}
[role='alert'] {
  margin-block: 1rem;
  font-size: 0.875rem;
  color: var(--error);
}
</style>
