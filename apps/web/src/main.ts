import '@fontsource/bodoni-moda/latin-400.css'
import '@fontsource/bodoni-moda/latin-500.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import './validation.ts'
import './theme.ts'
import { createApp } from 'vue'
import { parseDefinition } from '@askflow/contracts'
import App from './App.vue'
import './base.css'

async function waitForFonts() {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  const faces = [
    '400 2rem "Bodoni Moda"',
    '400 1rem "DM Sans"',
    '500 1rem "DM Sans"',
    '600 1rem "DM Sans"',
    '400 1rem "JetBrains Mono"',
    '500 1rem "JetBrains Mono"',
  ]
  await Promise.race([
    Promise.allSettled(faces.map((face) => document.fonts.load(face))).then(
      () => document.fonts.ready,
    ),
    new Promise((resolve) => setTimeout(resolve, 1200)),
  ])
}

const source = document.getElementById('local-definition')?.textContent
const isExample = import.meta.env.DEV && location.pathname === '/' && !source
const [local] = await Promise.all([
  Promise.resolve(
    source ??
      (isExample ? (await import('../../../examples/purchase-review.json?raw')).default : null),
  ),
  waitForFonts(),
])

createApp(App, { initialFlow: local ? parseDefinition(local) : undefined }).mount('#app')
