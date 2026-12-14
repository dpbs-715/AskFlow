import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { FlowFailure } from '../failure.ts'

// Called inside the same write transaction as the business change, after access checks.
export function once<T>(
  db: DatabaseSync,
  scope: string,
  key: string,
  input: unknown,
  schema: { parse(source: unknown): T },
  change: () => T,
): T {
  const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex')
  const prior = db
    .prepare('SELECT digest, result FROM accepted_requests WHERE scope = ? AND request_key = ?')
    .get(scope, key)
  if (prior) {
    if (prior.digest !== digest) throw new FlowFailure(409, { code: 'key_conflict' })
    return schema.parse(JSON.parse(String(prior.result)))
  }
  const result = change()
  db.prepare(
    'INSERT INTO accepted_requests (scope, request_key, digest, result) VALUES (?, ?, ?, ?)',
  ).run(scope, key, digest, JSON.stringify(result))
  return result
}
