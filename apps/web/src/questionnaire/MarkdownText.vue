<script lang="ts">
import MarkdownIt from 'markdown-it'

// Keep comparisons and emphasis, but never render user HTML or fetch external resources.
const markdown = new MarkdownIt({ html: false, linkify: false }).disable([
  'image',
  'link',
  'autolink',
])
</script>

<script setup lang="ts">
import { computed } from 'vue'

const { source } = defineProps<{ source: string }>()
const html = computed(() => markdown.render(source))
</script>

<template>
  <div class="markdown" v-html="html"></div>
</template>

<style scoped>
.markdown {
  font-size: 0.92rem;
  line-height: 1.75;
  color: var(--body);
  overflow-x: auto;
}
.markdown :deep(> :first-child) {
  margin-top: 0;
}
.markdown :deep(> :last-child) {
  margin-bottom: 0;
}
.markdown :deep(p + p) {
  margin-top: 0.7rem;
}
.markdown :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin-block: 1.15rem;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
.markdown :deep(th),
.markdown :deep(td) {
  min-width: 6rem;
  border-bottom: 1px solid var(--line);
  padding: 0.55rem 0.75rem 0.55rem 0;
  text-align: left;
}
.markdown :deep(th) {
  font-family: var(--font-detail);
  font-size: 0.74rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--muted);
  border-bottom-color: var(--control-line);
}
.markdown :deep(strong) {
  font-weight: 600;
  color: var(--ink);
}
.markdown :deep(code) {
  font-family: var(--font-detail);
  font-size: 0.86em;
}
@media (max-width: 38rem) {
  .markdown :deep(th),
  .markdown :deep(td) {
    min-width: 5rem;
    padding-right: 0.5rem;
  }
}
</style>
