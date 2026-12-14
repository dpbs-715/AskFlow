import type { DatabaseSync } from 'node:sqlite'
import type { HttpBindings } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie } from 'hono/cookie'
import {
  adminFlowsPath,
  answerWriteSchema,
  joinSchema,
  shareIdSchema,
  operations,
  publicFlowsPath,
  type Operation,
} from '@askflow/contracts'
import { limitPublicRequests, protectManagement } from './access.ts'
import { FlowFailure, invalid, notFound } from './failure.ts'
import { joinFlow } from './storage/participants.ts'
import { readFlow, saveAnswer } from './storage/flows.ts'
import { managementRoutes } from './admin.ts'
import { jsonBody, mutation } from './input.ts'

interface AppConfig {
  db: DatabaseSync
  apiKey: string
  endpoint: string
  webRoot?: string
}

const participantCookie = 'askflow_participant'
const credentialLifetimeSeconds = 365 * 24 * 60 * 60
const maxDefinitionBytes = 1024 * 1024
const maxWriteBytes = 64 * 1024
const tooLarge = (c: Context) => c.json({ code: 'too_large' }, 413)

export function createApp({ db, apiKey, endpoint, webRoot }: AppConfig) {
  const app = new Hono<{ Bindings: HttpBindings }>()
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    c.header('Referrer-Policy', 'no-referrer')
    c.header('X-Robots-Tag', 'noindex, nofollow')
    c.header('X-Content-Type-Options', 'nosniff')
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    )
    await next()
  })
  app.use('/api/v1/admin/*', protectManagement(apiKey))
  app.use('/api/v1/admin/*', bodyLimit({ maxSize: maxDefinitionBytes, onError: tooLarge }))
  app.route(adminFlowsPath, managementRoutes(db, endpoint))

  app.use('/api/v1/public/*', limitPublicRequests())
  app.use('/api/v1/public/*', bodyLimit({ maxSize: maxWriteBytes, onError: tooLarge }))
  const shared = `${publicFlowsPath}/:shareId`
  app.get(shared, (c) =>
    c.json(readFlow(db, c.req.param('shareId'), getCookie(c, participantCookie))),
  )
  app.post(`${shared}/join`, async (c) => {
    const shareId = c.req.param('shareId')
    if (!shareIdSchema.safeParse(shareId).success) return notFound()
    const input = joinSchema.safeParse(await jsonBody(c))
    if (!input.success) return invalid('nickname')
    const { participant, credential } = joinFlow(
      db,
      shareId,
      input.data.nickname,
      getCookie(c, participantCookie),
    )
    if (credential) {
      setCookie(c, participantCookie, credential, {
        path: `${publicFlowsPath}/${shareId}`,
        httpOnly: true,
        sameSite: 'Strict',
        secure: new URL(endpoint).protocol === 'https:',
        maxAge: credentialLifetimeSeconds,
      })
    }
    return c.json(participant)
  })
  for (const operation of Object.keys(operations) as Operation[]) {
    app.on(operations[operation], `${shared}/questions/:qid/${operation}`, async (c) => {
      const { key, input } = await mutation(c, answerWriteSchema)
      return c.json(
        saveAnswer(db, {
          shareId: c.req.param('shareId'),
          credential: getCookie(c, participantCookie),
          questionId: c.req.param('qid'),
          operation,
          key,
          input,
        }),
      )
    })
  }

  app.all('/api/*', (c) => c.json({ code: 'not_found' }, 404))
  if (webRoot) {
    app.get('/assets/*', serveStatic({ root: webRoot }))
    const index = serveStatic({ root: webRoot, path: 'index.html' })
    app.get('/', index)
    app.get('/:shareId', index)
  }
  app.notFound((c) => c.json({ code: 'not_found' }, 404))
  app.onError((error, c) => {
    if (error instanceof FlowFailure) return c.json(error.details, error.status)
    console.error('AskFlow request failed:', c.req.method, c.req.routePath, error.name)
    return c.json({ code: 'internal' }, 500)
  })
  return app
}
