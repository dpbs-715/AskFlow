import {
  adminFlowsPath,
  appendResultSchema,
  decisionResultSchema,
  definitionResultSchema,
  endpointSchema,
  flowListSchema,
  historySchema,
  identifierSchema,
  publicationSchema,
  resultsSchema,
  stateResultSchema,
  type AppendInput,
  type ConfirmInput,
  type FlowDefinition,
  type ResultQuery,
} from '@askflow/contracts'
import { request, requestMarkdown } from './request.ts'

export { ApiError } from './request.ts'

interface AdminConfig {
  endpoint: string
  apiKey: string
}

export function publish(config: AdminConfig, definition: FlowDefinition, requestKey: string) {
  return adminClient(config).publish(definition, requestKey)
}

export function adminClient(config: AdminConfig) {
  const base = endpointSchema.parse(config.endpoint) + adminFlowsPath
  const headers = { Authorization: `Bearer ${config.apiKey}` }
  const segment = (id: string) => encodeURIComponent(identifierSchema.parse(id))
  const flow = (id: string) => `${base}/${segment(id)}`
  const question = (id: string, qid: string) => `${flow(id)}/questions/${segment(qid)}`
  function post<T>(url: string, schema: { parse(input: unknown): T }, input: unknown, key: string) {
    return request(url, schema, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(input),
    })
  }
  return {
    publish: (definition: FlowDefinition, key: string) =>
      post(base, publicationSchema, { definition, publish: true }, key),
    list: () => request(base, flowListSchema, { headers }),
    definition: (id: string) => request(flow(id), definitionResultSchema, { headers }),
    history: (id: string, qid: string) =>
      request(`${question(id, qid)}/history`, historySchema, { headers }),
    async results(id: string, query: ResultQuery) {
      const url = `${flow(id)}/results?${new URLSearchParams(query)}`
      return query.format === 'markdown'
        ? requestMarkdown(url, { headers })
        : request(url, resultsSchema, { headers })
    },
    append: (id: string, input: AppendInput, key: string) =>
      post(`${flow(id)}/questions`, appendResultSchema, input, key),
    confirm: (id: string, qid: string, input: ConfirmInput, key: string) =>
      post(`${question(id, qid)}/confirm`, decisionResultSchema, input, key),
    reopenQuestion: (id: string, qid: string, expectedDecisionRevision: number, key: string) =>
      post(`${question(id, qid)}/reopen`, decisionResultSchema, { expectedDecisionRevision }, key),
    close: (id: string, allowPending: boolean, key: string) =>
      post(`${flow(id)}/close`, stateResultSchema, { allowPending }, key),
    reopen: (id: string, key: string) => post(`${flow(id)}/reopen`, stateResultSchema, {}, key),
  }
}
