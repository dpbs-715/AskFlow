import type { Context } from 'hono'
import { requestKeySchema } from '@askflow/contracts'
import { invalid } from './failure.ts'

interface InputSchema<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } }
}

export function validated<T>(schema: InputSchema<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success)
    return invalid(...result.error.issues.map((issue) => issue.path.join('.') || 'body'))
  return result.data
}

export async function jsonBody(c: Context): Promise<unknown> {
  if (!/^application\/json(?:;|$)/i.test(c.req.header('Content-Type') ?? ''))
    return invalid('Content-Type')
  return c.req.json().catch(() => invalid('body'))
}

export async function mutation<T>(c: Context, schema: InputSchema<T>) {
  const key = requestKeySchema.safeParse(c.req.header('Idempotency-Key'))
  if (!key.success) return invalid('Idempotency-Key')
  return { key: key.data, input: validated(schema, await jsonBody(c)) }
}
