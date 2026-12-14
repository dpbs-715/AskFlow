<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { inputLimits, nicknameSchema, shareIdSchema, type PublicFlow } from '@askflow/contracts'
import { ApiError, publicClient } from '@askflow/client/public'
import { language, t } from '../i18n/index.ts'
import { animateEntrance, createRevealHooks } from '../motion.ts'
import BookStage from '../questionnaire/BookStage.vue'
import FlowCover from '../questionnaire/FlowCover.vue'
import Questionnaire from '../questionnaire/Questionnaire.vue'
import PageLoader from './PageLoader.vue'

const entryPage = useTemplateRef<HTMLElement>('entryPage')
const reveal = createRevealHooks({ enterDuration: 0.22, leaveDuration: 0.16, y: 4 })
let entryEntrance: ReturnType<typeof animateEntrance> = null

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
const coverOpen = ref(false)
const inlineJoinOpen = ref(false)

const confirmedCount = computed(() => flow.value?.confirmations.length ?? 0)

async function load() {
  if (loading.value || !client) return
  loading.value = true
  failure.value = undefined
  try {
    const loaded = await client.read()
    flow.value = loaded
    language.value = loaded.definition.language
    coverOpen.value = loaded.status === 'open' && !loaded.participant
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

function enterViewOnly() {
  if (joining.value) return
  coverOpen.value = false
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
    inlineJoinOpen.value = false
    if (coverOpen.value) {
      coverOpen.value = false
    }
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
  else {
    entryEntrance = animateEntrance(entryPage.value, 'h1, .input-row', {
      y: 10,
      duration: 0.38,
      stagger: 0.06,
      ease: 'power3.out',
    })
  }
})

onUnmounted(() => {
  entryEntrance?.revert()
  reveal.cleanup()
})
</script>

<template>
  <BookStage v-if="flow && client" :cover-open="coverOpen">
    <template #cover>
      <FlowCover :flow="flow.definition" :confirmed="confirmedCount">
        <form class="cover-form" @submit.prevent="join">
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
            <button
              class="primary-btn"
              type="submit"
              :disabled="joining || !name.trim()"
              :aria-busy="joining"
            >
              {{ joining ? t.joining : t.join }}
            </button>
          </div>
          <div class="cover-secondary">
            <button class="ghost-link" type="button" :disabled="joining" @click="enterViewOnly">
              {{ t.viewOnly }}
            </button>
          </div>
          <p v-if="joinFailure" role="alert">{{ t[joinFailure] }}</p>
        </form>
      </FlowCover>
    </template>

    <template #content>
      <Questionnaire
        :key="flow.participant?.id ?? 'guest'"
        :flow="flow.definition"
        :shared="{ flow, client }"
      >
        <p v-if="flow.status === 'closed'" class="read-only">{{ t.closed }}</p>
        <p v-else-if="flow.participant" class="joined">
          <span class="joined-label">{{ t.nickname }}</span>
          <strong>{{ flow.participant.nickname }}</strong>
        </p>
        <div v-else class="view-only-strip">
          <Transition
            mode="out-in"
            :css="false"
            @enter="reveal.onEnter"
            @enter-cancelled="reveal.onCancel"
            @leave="reveal.onLeave"
            @leave-cancelled="reveal.onCancel"
          >
            <div v-if="!inlineJoinOpen" key="strip" class="strip-row">
              <span class="strip-label">{{ t.viewOnlyBanner }}</span>
              <button class="strip-action" type="button" @click="inlineJoinOpen = true">
                {{ t.joinToAnswer }}
              </button>
            </div>
            <form v-else key="join" class="inline-join-form" @submit.prevent="join">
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
                <button
                  class="primary-btn"
                  type="submit"
                  :disabled="joining || !name.trim()"
                  :aria-busy="joining"
                >
                  {{ joining ? t.joining : t.join }}
                </button>
                <button
                  class="ghost-link cancel-btn"
                  type="button"
                  :disabled="joining"
                  @click="inlineJoinOpen = false"
                >
                  {{ t.cancel }}
                </button>
              </div>
              <p v-if="joinFailure" role="alert">{{ t[joinFailure] }}</p>
            </form>
          </Transition>
        </div>
      </Questionnaire>
    </template>
  </BookStage>

  <PageLoader v-else-if="loading || (client && !failure)" :label="t.loading" />

  <main v-else ref="entryPage" class="container entry-page">
    <form v-if="!path" @submit.prevent="openLink">
      <h1>{{ t.openReview }}</h1>
      <div class="input-row">
        <input v-model="link" :aria-label="t.shareLink" :placeholder="t.shareLink" required />
        <button class="primary-btn" type="submit" :disabled="!link.trim()">{{ t.open }}</button>
      </div>
    </form>
    <p v-if="failure" role="alert">{{ t[failure] }}</p>
    <button
      v-if="failure && client && failure !== 'invalidLink'"
      class="primary-btn"
      type="button"
      @click="load"
    >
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
.joined,
.read-only,
.view-only-strip {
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
.view-only-strip {
  padding: 0.85rem 1rem;
  border: 1px solid var(--line);
  background: var(--surface);
}
.strip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}
.strip-label {
  font-family: var(--font-detail);
  font-size: 0.74rem;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.strip-action {
  min-height: 2rem;
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--accent);
}
.strip-action:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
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
.primary-btn {
  min-height: 2.65rem;
  background: var(--action-bg);
  color: var(--action-ink);
  border-radius: 0;
  padding: 0.6rem 1.2rem;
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
.cover-form .input-row {
  max-width: 32rem;
}
.cover-form input,
.cover-form .primary-btn {
  min-height: 2.75rem;
}
.cover-secondary {
  margin-top: 1.05rem;
  display: flex;
  align-items: center;
}
.ghost-link {
  min-height: 2.5rem;
  font-size: 0.84rem;
  font-weight: 450;
  color: var(--muted);
}
@media (max-width: 32rem) {
  .cover-form .input-row {
    flex-direction: column;
  }
  .cover-form .primary-btn {
    width: 100%;
  }
}
.ghost-link:hover:enabled {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.cancel-btn {
  padding-inline: 0.35rem;
}
[role='alert'] {
  margin-block: 1rem 0;
  font-size: 0.875rem;
  color: var(--error);
}
</style>
