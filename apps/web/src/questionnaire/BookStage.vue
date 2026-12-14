<script setup lang="ts">
import { computed, nextTick, onUnmounted, provide, readonly, ref, useTemplateRef, watch } from 'vue'
import {
  captureCoverSnapshot,
  playWebGLBookCurl,
  type BookCurlHandle,
  type CoverSnapshot,
} from '../book-curl.ts'
import { bookTurningKey, prefersReducedMotion } from '../motion.ts'

const { coverOpen } = defineProps<{ coverOpen: boolean }>()
const coverLayerRef = useTemplateRef<HTMLElement>('coverLayer')
const curlCanvasRef = useTemplateRef<HTMLCanvasElement>('curlCanvas')
const phase = ref<'idle' | 'preparing' | 'curling'>('idle')
const curlRect = ref({ top: 0, width: 0, height: 0 })

const turning = computed(() => phase.value !== 'idle')
const showCover = computed(() => coverOpen || phase.value === 'preparing')
const showContent = computed(() => !coverOpen && phase.value !== 'preparing')

provide(bookTurningKey, readonly(turning))

let activeCurl: BookCurlHandle | null = null
let turnToken = 0

function stopCurl() {
  activeCurl?.cleanup()
  activeCurl = null
}

watch(
  () => coverOpen,
  async (next, prev) => {
    const token = ++turnToken
    stopCurl()

    if (prev && !next) {
      if (prefersReducedMotion()) {
        phase.value = 'idle'
        window.scrollTo(0, 0)
        return
      }

      const coverEl = coverLayerRef.value
      const snapshot: CoverSnapshot | null = coverEl ? captureCoverSnapshot(coverEl) : null
      if (!snapshot) {
        phase.value = 'idle'
        window.scrollTo(0, 0)
        return
      }

      // Phase 1: Mount canvas ON TOP of the still-visible live Cover DOM so zero blank frames occur
      curlRect.value = {
        top: snapshot.topOffset,
        width: snapshot.width,
        height: snapshot.height,
      }
      phase.value = 'preparing'
      await nextTick()
      if (token !== turnToken || coverOpen) return

      const canvas = curlCanvasRef.value
      if (!canvas) {
        phase.value = 'idle'
        window.scrollTo(0, 0)
        return
      }

      // Render opaque Frame 0 synchronously onto canvas BEFORE hiding Cover or mounting Questionnaire
      activeCurl = playWebGLBookCurl(canvas, snapshot, () => {
        if (token !== turnToken) return
        activeCurl = null
        phase.value = 'idle'
      })

      if (activeCurl) {
        // Phase 2: Swap DOM & reset scroll safely behind the opaque Frame 0 cover canvas
        phase.value = 'curling'
        window.scrollTo(0, 0)
      } else {
        phase.value = 'idle'
        window.scrollTo(0, 0)
      }
      return
    }

    phase.value = 'idle'
  },
)

onUnmounted(() => {
  turnToken++
  stopCurl()
})
</script>

<template>
  <div class="book-stage">
    <div v-if="showContent" class="book-content">
      <slot name="content" />
    </div>
    <div
      v-if="showCover"
      ref="coverLayer"
      class="book-cover"
      :aria-hidden="phase === 'preparing' || undefined"
    >
      <slot name="cover" />
    </div>
    <canvas
      v-if="turning"
      ref="curlCanvas"
      class="book-curl-canvas"
      :style="{
        top: `${curlRect.top}px`,
        width: `${curlRect.width}px`,
        height: `${curlRect.height}px`,
      }"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.book-stage {
  position: relative;
}
.book-curl-canvas {
  position: fixed;
  left: 0;
  z-index: 5;
  pointer-events: none;
  display: block;
}
</style>
