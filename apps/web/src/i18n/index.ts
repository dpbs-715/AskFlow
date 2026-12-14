import { computed, ref } from 'vue'
import type { Language } from '@askflow/contracts'
import en from './en.json'
import zh from './zh-CN.json'

const catalogs: Record<Language, typeof en> = { en, 'zh-CN': zh }
export const language = ref<Language>('en')
export const t = computed(() => catalogs[language.value])
export const alternate = computed(() => (language.value === 'en' ? 'zh-CN' : 'en'))
export const alternateName = computed(() => catalogs[alternate.value].language)
