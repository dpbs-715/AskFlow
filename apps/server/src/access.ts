import { createHash, timingSafeEqual } from 'node:crypto'
import type { MiddlewareHandler } from 'hono'
import type { HttpBindings } from '@hono/node-server'

const digest = (value: string) => createHash('sha256').update(value).digest()

export function protectManagement(apiKey: string): MiddlewareHandler {
  if (!apiKey.trim()) throw new Error('Set ASKFLOW_API_KEY before starting AskFlow.')
  const expected = digest(`Bearer ${apiKey}`)
  return async (c, next) => {
    if (!timingSafeEqual(expected, digest(c.req.header('Authorization') ?? ''))) {
      return c.json({ code: 'unauthorized' }, 401)
    }
    await next()
  }
}

const windowMs = 60_000
const maxRequests = 240

export function limitPublicRequests(): MiddlewareHandler<{ Bindings: HttpBindings }> {
  const counts = new Map<string, number>()
  let reset = Date.now() + windowMs
  return async (c, next) => {
    const now = Date.now()
    if (now >= reset) {
      counts.clear()
      reset = now + windowMs
    }
    const address = c.env?.incoming?.socket.remoteAddress ?? 'local'
    const count = (counts.get(address) ?? 0) + 1
    counts.set(address, count)
    if (count > maxRequests) {
      c.header('Retry-After', String(Math.ceil((reset - now) / 1000)))
      return c.json({ code: 'rate_limited' }, 429)
    }
    await next()
  }
}
