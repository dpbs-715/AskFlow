<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>

<template>
  <div class="page-loader" role="status" aria-live="polite">
    <div class="loader-inner">
      <svg class="loader-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect width="32" height="32" rx="4" fill="var(--mark-bg)" />
        <path
          d="M6.5 10H12L16.5 16"
          fill="none"
          stroke="var(--mark-ink)"
          stroke-width="2.5"
          stroke-opacity="0.46"
        />
        <path d="M6.5 22H12L16.5 16H21.5" fill="none" stroke="var(--mark-ink)" stroke-width="2.5" />
        <rect x="20.5" y="13.5" width="5" height="5" fill="var(--mark-ink)" />
      </svg>
      <div class="loader-track" aria-hidden="true">
        <div class="loader-bar" />
      </div>
      <span class="loader-label">{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
.page-loader {
  min-height: calc(100dvh - var(--header-height));
  display: grid;
  place-items: center;
  padding: 2rem 1.25rem;
}
.loader-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.15rem;
}
.loader-mark {
  opacity: 0.92;
}
.loader-track {
  position: relative;
  width: 3rem;
  height: 1px;
  background: var(--line);
  overflow: hidden;
}
.loader-bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: 45%;
  background: var(--accent);
  animation: loader-glide 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.loader-label {
  font-family: var(--font-detail);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--muted);
}
@keyframes loader-glide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(240%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .loader-bar {
    width: 100%;
    opacity: 0.45;
    animation: none;
  }
}
</style>
