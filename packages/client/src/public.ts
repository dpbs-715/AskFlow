import {
  operations,
  participantSchema,
  publicFlowsPath,
  publicFlowSchema,
  snapshotSchema,
  shareIdSchema,
  type AnswerWrite,
  type Operation,
} from '@askflow/contracts'
import { request } from './request.ts'

export { ApiError } from './request.ts'

export function publicClient(shareId: string) {
  const path = `${publicFlowsPath}/${shareIdSchema.parse(shareId)}`
  return {
    read: () => request(path, publicFlowSchema, { credentials: 'same-origin' }),
    join(nickname: string) {
      return request(`${path}/join`, participantSchema, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname }),
      })
    },
    write(questionId: string, operation: Operation, input: AnswerWrite, key: string) {
      return request(
        `${path}/questions/${encodeURIComponent(questionId)}/${operation}`,
        snapshotSchema,
        {
          method: operations[operation],
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
          body: JSON.stringify(input),
        },
      )
    },
  }
}

export type PublicClient = ReturnType<typeof publicClient>
