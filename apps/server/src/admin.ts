import type { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import {
  appendSchema,
  closeSchema,
  confirmSchema,
  publishSchema,
  reopenFlowSchema,
  reopenQuestionSchema,
  resultQuerySchema,
} from '@askflow/contracts'
import { mutation, validated } from './input.ts'
import { markdownResults } from './markdown.ts'
import { publishFlow } from './storage/flows.ts'
import {
  appendQuestions,
  changeFlowState,
  decideQuestion,
  listFlows,
} from './storage/management.ts'
import { findFlow } from './storage/records.ts'
import { questionHistory, results } from './storage/results.ts'

export function managementRoutes(db: DatabaseSync, endpoint: string) {
  const admin = new Hono()
  admin.get('/', (c) => c.json(listFlows(db)))
  admin.post('/', async (c) => {
    const { key, input } = await mutation(c, publishSchema)
    return c.json(publishFlow(db, endpoint, input.definition, key), 201)
  })
  admin.get('/:id', (c) => c.json(findFlow(db, { flowId: c.req.param('id') })))
  admin.get('/:id/results', (c) => {
    const query = validated(resultQuerySchema, c.req.query())
    const report = results(db, c.req.param('id'), query.scope)
    if (query.format === 'markdown') {
      c.header('Content-Type', 'text/markdown; charset=utf-8')
      return c.body(markdownResults(report))
    }
    return c.json(report)
  })
  admin.get('/:id/questions/:qid/history', (c) =>
    c.json(questionHistory(db, c.req.param('id'), c.req.param('qid'))),
  )
  admin.post('/:id/questions', async (c) => {
    const { key, input } = await mutation(c, appendSchema)
    return c.json(appendQuestions(db, c.req.param('id'), input, key))
  })
  admin.post('/:id/questions/:qid/confirm', async (c) => {
    const command = await mutation(c, confirmSchema)
    return c.json(
      decideQuestion(db, { flowId: c.req.param('id'), questionId: c.req.param('qid'), ...command }),
    )
  })
  admin.post('/:id/questions/:qid/reopen', async (c) => {
    const command = await mutation(c, reopenQuestionSchema)
    return c.json(
      decideQuestion(db, { flowId: c.req.param('id'), questionId: c.req.param('qid'), ...command }),
    )
  })
  admin.post('/:id/close', async (c) => {
    const { input, key } = await mutation(c, closeSchema)
    return c.json(changeFlowState(db, c.req.param('id'), { action: 'close', ...input }, key))
  })
  admin.post('/:id/reopen', async (c) => {
    const { key } = await mutation(c, reopenFlowSchema)
    return c.json(changeFlowState(db, c.req.param('id'), { action: 'reopen' }, key))
  })
  return admin
}
