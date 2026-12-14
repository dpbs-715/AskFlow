import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { participantSchema, type Participant } from '@askflow/contracts'
import { FlowFailure, notFound } from '../failure.ts'
import { transaction } from './database.ts'

const digest = (credential: string) => createHash('sha256').update(credential).digest('hex')

export function participantFor(
  db: DatabaseSync,
  flowId: string,
  credential?: string,
): Participant | null {
  if (!credential) return null
  const row = db
    .prepare('SELECT id, nickname FROM participants WHERE flow_id = ? AND credential_hash = ?')
    .get(flowId, digest(credential))
  return row ? participantSchema.parse(row) : null
}

export function joinFlow(db: DatabaseSync, shareId: string, nickname: string, credential?: string) {
  return transaction(db, 'write', () => {
    const flow = db.prepare('SELECT id, status FROM flows WHERE share_id = ?').get(shareId)
    if (!flow) return notFound()
    if (flow.status !== 'open') throw new FlowFailure(409, { code: 'closed' })
    const flowId = String(flow.id)
    const existing = participantFor(db, flowId, credential)
    if (existing) return { participant: existing, credential: undefined }

    const token = randomBytes(32).toString('base64url')
    const participant = { id: randomUUID(), nickname }
    db.prepare(
      'INSERT INTO participants (flow_id, id, nickname, credential_hash) VALUES (?, ?, ?, ?)',
    ).run(flowId, participant.id, nickname, digest(token))
    return { participant, credential: token }
  })
}
