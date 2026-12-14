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
  font-size: 0.965rem;
  line-height: 1.65;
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
  margin-top: 0.65rem;
}
.markdown :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin-block: 1rem;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}
.markdown :deep(th),
.markdown :deep(td) {
  min-width: 6rem;
  border: 1px solid var(--line);
  padding: 0.45rem 0.7rem;
  text-align: left;
}
.markdown :deep(th) {
  background: var(--canvas);
  color: var(--ink);
}
.markdown :deep(strong) {
  font-weight: 600;
}
@media (max-width: 38rem) {
  .markdown :deep(th),
  .markdown :deep(td) {
    min-width: 5rem;
    padding-inline: 0.4rem;
  }
}
</style>
