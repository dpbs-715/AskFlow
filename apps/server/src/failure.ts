import type { ApiFailure } from '@askflow/contracts'

export class FlowFailure extends Error {
  readonly status: 403 | 404 | 409 | 422
  readonly details: ApiFailure

  constructor(status: FlowFailure['status'], details: ApiFailure) {
    super(details.code)
    this.status = status
    this.details = details
  }
}

export function invalid(...fields: string[]): never {
  throw new FlowFailure(422, { code: 'invalid_input', fields })
}

export function notFound(): never {
  throw new FlowFailure(404, { code: 'not_found' })
}
