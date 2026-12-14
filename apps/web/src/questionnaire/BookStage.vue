<script setup lang="ts">
import { nextTick, onUnmounted, provide, readonly, ref, useTemplateRef, watch } from 'vue'
import {
  animateBookTurn,
  bookTurningKey,
  prefersReducedMotion,
  type BookTurnHandle,
} from '../motion.ts'

const { coverOpen } = defineProps<{ coverOpen: boolean }>()
const stageRef = useTemplateRef<HTMLElement>('stage')
const coverLayerRef = useTemplateRef<HTMLElement>('coverLayer')
const contentLayerRef = useTemplateRef<HTMLElement>('contentLayer')
const turning = ref(false)

provide(bookTurningKey, readonly(turning))

let activeTurn: BookTurnHandle | null = null
let turnToken = 0

function stopTurn() {
  activeTurn?.cleanup()
  activeTurn = null
}

watch(
  () => coverOpen,
  async (next, prev) => {
    const token = ++turnToken
    stopTurn()

    if (prev && !next) {
      if (prefersReducedMotion()) {
        turning.value = false
        return
      }
      turning.value = true
      await nextTick()
      if (token !== turnToken || coverOpen) return

      const stage = stageRef.value
      const coverLayer = coverLayerRef.value
      const contentLayer = contentLayerRef.value
      if (!stage || !coverLayer || !contentLayer) {
        turning.value = false
        return
      }

      activeTurn = animateBookTurn({
        stage,
        coverLayer,
        contentLayer,
        onComplete: () => {
          if (token !== turnToken) return
          activeTurn = null
          turning.value = false
        },
      })
      return
    }

    turning.value = false
  },
)

onUnmounted(() => {
  turnToken++
  stopTurn()
})

defineExpose({ stageRef, coverLayerRef, contentLayerRef, turning })
</script>

<template>
  <div ref="stage" class="book-stage" :class="{ turning }">
    <div v-if="!coverOpen || turning" ref="contentLayer" class="book-content">
      <slot name="content" />
    </div>
    <div
      v-if="coverOpen || turning"
      ref="coverLayer"
      class="book-cover"
      :class="{ 'is-turning': turning }"
      :aria-hidden="turning || undefined"
    >
      <slot name="cover" />
    </div>
  </div>
</template>

<style scoped>
.book-stage {
  position: relative;
}
.book-stage.turning {
  perspective: 1800px;
  perspective-origin: 42% 38%;
  overflow-x: clip;
}
.book-cover.is-turning {
  position: fixed;
  inset: var(--header-height) 0 0 0;
  z-index: 4;
  background: color-mix(in srgb, var(--bg) calc(var(--book-backdrop, 1) * 100%), transparent);
  transform-style: preserve-3d;
  pointer-events: none;
}
</style>
