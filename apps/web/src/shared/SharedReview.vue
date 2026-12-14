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
      {{ t.nickname }}: <strong>{{ flow.participant.nickname }}</strong>
    </p>
    <form v-else @submit.prevent="join">
      <p>{{ t.joinHint }}</p>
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
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <p v-if="failure" role="alert">{{ t[failure] }}</p>
    <button v-if="failure && client && failure !== 'invalidLink'" type="button" @click="load">
      {{ t.retry }}
    </button>
  </main>
</template>

<style scoped>
.entry-page {
  max-width: 36rem;
  padding-block: 12vh;
}
h1 {
  font-size: 1.6rem;
}
form,
.joined,
.read-only {
  margin-top: 1.25rem;
}
form,
.joined {
  color: var(--body);
  font-size: 0.94rem;
}
.read-only {
  color: var(--amber);
}
.input-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: 0.65rem;
}
input {
  min-width: 0;
  flex: 1 1 10rem;
  border: 1px solid var(--field-line);
  font-size: 1rem;
  border-radius: var(--radius-field);
  padding: 0.6rem 0.8rem;
}
button {
  min-height: 2.75rem;
  background: var(--blue);
  color: var(--paper);
  border-radius: var(--radius-field);
  padding: 0.6rem 1rem;
}
button:hover:enabled {
  background: var(--blue-dark);
}
[role='alert'] {
  margin-block: 1rem;
  color: var(--error);
}
</style>
