import { readFile } from 'node:fs/promises'
import { ApiError, adminClient } from '@askflow/client/admin'
import {
  appendFileSchema,
  confirmSchema,
  identifierSchema,
  requestKeySchema,
  resultQuerySchema,
  type FlowDefinition,
} from '@askflow/contracts'
import { managementConfig } from './config.ts'

interface Command {
  command: string
  flowId?: string
  file?: string
  definition?: FlowDefinition
  values: Record<string, string | boolean | undefined>
}

function revision(value: unknown, name: string, minimum = 1) {
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < minimum
  ) {
    throw new Error(`Use --${name} with an integer of at least ${minimum}.`)
  }
  return Number(value)
}

function questionId(value: unknown) {
  const parsed = identifierSchema.safeParse(value)
  if (!parsed.success) throw new Error('Specify a valid --question ID.')
  return parsed.data
}

async function followUp(file: string) {
  const contents = await readFile(file, 'utf8')
  let input: unknown
  try {
    input = JSON.parse(contents.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Invalid follow-up JSON.')
  }
  const parsed = appendFileSchema.safeParse(input)
  if (!parsed.success)
    throw new Error(
      `Invalid follow-up: ${parsed.error.issues.map((issue) => issue.path.join('.') || 'file').join(', ')}`,
    )
  return parsed.data
}

function print(output: unknown) {
  if (typeof output === 'string') process.stdout.write(output)
  else console.log(JSON.stringify(output, null, 2))
}

function checkConfirmation(values: Command['values']) {
  const input = confirmSchema.safeParse({
    participantId: values.participant,
    expectedQuestionRevision: revision(values['question-revision'], 'question-revision'),
    expectedRevision: revision(values.revision, 'revision'),
    expectedDecisionRevision: revision(values['decision-revision'] ?? '0', 'decision-revision', 0),
  })
  if (!input.success) throw new Error('Specify the --participant ID from results.')
  return input.data
}

function requestRunner(command: string) {
  return async function remote<T>(action: Promise<T>, retry?: string) {
    try {
      return await action
    } catch (error) {
      if (error instanceof ApiError && error.failure.code !== 'internal') {
        const { code, fields } = error.failure
        const detail = fields?.length ? `: ${JSON.stringify(fields)}` : ''
        const hint =
          code === 'required_pending'
            ? ' Review these questions or add --allow-pending to close without confirming them.'
            : ''
        throw new Error(`${command} failed: ${code}${detail}.${hint}`)
      }
      if (retry)
        throw new Error(`Could not verify ${command}. Retry the same command with ${retry}`)
      throw new Error(`Could not read ${command}. Check the server and ASKFLOW_ENDPOINT.`)
    }
  }
}

export async function manage({ command, flowId, values, definition, file }: Command) {
  const client = adminClient(await managementConfig())
  const remote = requestRunner(command)
  const key = requestKeySchema.safeParse(values['request-id'] ?? crypto.randomUUID())
  if (!key.success) throw new Error('Invalid --request-id.')
  const retry = `--request-id ${key.data}`
  if (command === 'publish' && definition)
    return print(await remote(client.publish(definition, key.data), retry))
  if (command === 'list') return print(await remote(client.list()))
  if (!flowId || !identifierSchema.safeParse(flowId).success)
    throw new Error('Specify a valid flow ID.')
  switch (command) {
    case 'status': {
      const report = await remote(client.results(flowId, { format: 'json', scope: 'all' }))
      if (typeof report === 'string') throw new Error('Expected JSON results.')
      const { title, status, definitionRevision, progress } = report
      const pendingRequired = report.questions
        .filter((q) => q.question.required && !q.confirmation)
        .map((q) => q.question.id)
      return print({ flowId, title, status, definitionRevision, progress, pendingRequired })
    }
    case 'results': {
      if (values.pending && values['confirmed-only'])
        throw new Error('Choose either --confirmed-only or --pending.')
      const query = resultQuerySchema.safeParse({
        format: values.format,
        scope: values.pending ? 'pending' : values['confirmed-only'] ? 'confirmed' : 'all',
      })
      if (!query.success) throw new Error('Use --format json or --format markdown.')
      return print(await remote(client.results(flowId, query.data)))
    }
    case 'history':
      return print(await remote(client.history(flowId, questionId(values.question))))
    case 'confirm': {
      const qid = questionId(values.question)
      const input = checkConfirmation(values)
      return print(await remote(client.confirm(flowId, qid, input, key.data), retry))
    }
    case 'append': {
      const patch = await followUp(file!)
      const version =
        values['definition-revision'] === undefined
          ? (await remote(client.definition(flowId))).definitionRevision
          : revision(values['definition-revision'], 'definition-revision')
      return print(
        await remote(
          client.append(flowId, { ...patch, expectedDefinitionRevision: version }, key.data),
          `${retry} --definition-revision ${version}`,
        ),
      )
    }
    case 'close':
      return print(await remote(client.close(flowId, !!values['allow-pending'], key.data), retry))
    case 'reopen': {
      if (values.question !== undefined || values['decision-revision'] !== undefined) {
        const qid = questionId(values.question)
        const version = revision(values['decision-revision'], 'decision-revision')
        return print(await remote(client.reopenQuestion(flowId, qid, version, key.data), retry))
      }
      return print(await remote(client.reopen(flowId, key.data), retry))
    }
    default:
      throw new Error('Unknown command.')
  }
}
