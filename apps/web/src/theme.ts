import { ref, watchEffect } from 'vue'

export type Theme = 'light' | 'dark'

const storageKey = 'askflow-theme'

function readStored(): Theme | null {
  try {
    const value = localStorage.getItem(storageKey)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function writeStored(value: Theme) {
  try {
    localStorage.setItem(storageKey, value)
  } catch {
    // Ignore storage restrictions in private or sandboxed contexts.
  }
}

const media =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

const stored = readStored()
const manual = ref(stored !== null)
export const theme = ref<Theme>(stored ?? (media?.matches ? 'dark' : 'light'))

media?.addEventListener('change', (event) => {
  if (!manual.value) theme.value = event.matches ? 'dark' : 'light'
})

watchEffect(() => {
  document.documentElement.dataset.theme = theme.value
})

export function toggleTheme() {
  const root = document.documentElement
  root.classList.add('theme-switching')
  manual.value = true
  const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  root.dataset.theme = next
  writeStored(next)
  void root.offsetHeight
  root.classList.remove('theme-switching')
}
