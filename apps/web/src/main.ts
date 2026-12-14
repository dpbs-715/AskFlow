import './validation.ts'
import { createApp } from 'vue'
import { parseDefinition } from '@askflow/contracts'
import App from './App.vue'
import './base.css'

const source = document.getElementById('local-definition')?.textContent
const isExample = import.meta.env.DEV && location.pathname === '/' && !source
const local =
  source ??
  (isExample ? (await import('../../../examples/purchase-review.json?raw')).default : null)
createApp(App, { initialFlow: local ? parseDefinition(local) : undefined, isExample }).mount('#app')
