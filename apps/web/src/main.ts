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

const source = document.getElementById('local-definition')?.textContent
const isExample = import.meta.env.DEV && location.pathname === '/' && !source
const local =
  source ??
  (isExample ? (await import('../../../examples/purchase-review.json?raw')).default : null)
createApp(App, { initialFlow: local ? parseDefinition(local) : undefined }).mount('#app')
