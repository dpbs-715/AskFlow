#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { languageSchema, parseDefinition } from '@askflow/contracts'
import { activeEndpoint, initialize } from './config.ts'
import { manage } from './management.ts'

const usage = `Usage: pnpm askflow <command> [arguments] [options]

Local commands:
  init [--endpoint URL] [--key-stdin]  Save a service URL; --key-stdin requires --endpoint.
  config                               Show the effective service URL, never the key.
  validate FILE
  preview FILE [--language en|zh-CN]

Management commands (use init or ASKFLOW_ENDPOINT; authentication required):
  publish FILE [--language en|zh-CN]
  list
  status FLOW
  results FLOW [--format json|markdown] [--confirmed-only | --pending]
  history FLOW --question ID
  confirm FLOW --question ID --participant ID --question-revision N --revision N [--decision-revision N]
  reopen FLOW --question ID --decision-revision N
  append FLOW FILE [--definition-revision N]
  close FLOW [--allow-pending]
  reopen FLOW

Confirm selects an exact saved answer, including notes, and locks the question for everyone.
Use --request-id ID to retry the same management write. Run results first to inspect versions.`

const text = { type: 'string' } as const
const flag = { type: 'boolean' } as const
const options = {
  help: { ...flag, short: 'h' },
  endpoint: text,
  'key-stdin': flag,
  language: text,
  'request-id': text,
  format: text,
  'confirmed-only': flag,
  pending: flag,
  question: text,
  participant: text,
  'question-revision': text,
  revision: text,
  'decision-revision': text,
  'definition-revision': text,
  'allow-pending': flag,
}

const commands: Record<string, { count: number; flags: string[] }> = {
  init: { count: 0, flags: ['endpoint', 'key-stdin'] },
  config: { count: 0, flags: [] },
  validate: { count: 1, flags: [] },
  preview: { count: 1, flags: ['language'] },
  publish: { count: 1, flags: ['language', 'request-id'] },
  list: { count: 0, flags: [] },
  status: { count: 1, flags: [] },
  results: { count: 1, flags: ['format', 'confirmed-only', 'pending'] },
  history: { count: 1, flags: ['question'] },
  confirm: {
    count: 1,
    flags: [
      'question',
      'participant',
      'question-revision',
      'revision',
      'decision-revision',
      'request-id',
    ],
  },
  append: { count: 2, flags: ['definition-revision', 'request-id'] },
  close: { count: 1, flags: ['allow-pending', 'request-id'] },
  reopen: { count: 1, flags: ['question', 'decision-revision', 'request-id'] },
}

async function run(args: string[]) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options })
  if (values.help) return console.log(usage)
  const [command, target, file] = positionals
  if (!command || !Object.hasOwn(commands, command)) throw new Error(usage)
  const spec = commands[command]!
  if (
    positionals.length !== spec.count + 1 ||
    positionals.some((arg) => !arg.trim()) ||
    Object.keys(values).some((key) => !spec.flags.includes(key))
  )
    throw new Error(usage)

  if (command === 'init') return initialize(values.endpoint, values['key-stdin'])
  if (command === 'config') return console.log(JSON.stringify(await activeEndpoint(), null, 2))
  if (command === 'validate' || command === 'preview' || command === 'publish') {
    const flow = parseDefinition(await readFile(target!, 'utf8'))
    if (command === 'validate') {
      const count = flow.sections.reduce((sum, section) => sum + section.questions.length, 0)
      console.log(
        `Valid AskFlow v${flow.schemaVersion} file. Sections: ${flow.sections.length}. Questions: ${count}.`,
      )
      return
    }
    if (values.language !== undefined) {
      const language = languageSchema.safeParse(
        values.language === 'zh' ? 'zh-CN' : values.language,
      )
      if (!language.success) throw new Error('Use --language en or --language zh-CN.')
      flow.language = language.data
    }
    if (command === 'preview') {
      const { startPreview } = await import('@askflow/web/preview')
      const preview = await startPreview(flow)
      console.log(`Local preview: ${preview.url}\nAnswers are not saved. Press Ctrl+C to stop.`)
      return
    }
    return manage({ command, values, definition: flow })
  }
  await manage({ command, flowId: target, file, values })
}

run(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'AskFlow failed.')
  process.exitCode = 1
})
