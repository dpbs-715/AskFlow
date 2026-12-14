import { apiErrorSchema, type ApiFailure } from '@askflow/contracts'

export class ApiError extends Error {
  readonly failure: ApiFailure
  constructor(failure: ApiFailure) {
    super(failure.code)
    this.failure = failure
  }
}

async function send(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    credentials: 'omit',
    ...init,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new ApiError(apiErrorSchema.parse(await response.json()))
  return response
}

export async function request<T>(
  url: string,
  schema: { parse(input: unknown): T },
  init?: RequestInit,
): Promise<T> {
  const response = await send(url, init)
  return schema.parse(await response.json())
}

export async function requestMarkdown(url: string, init: RequestInit) {
  const response = await send(url, init)
  if (!response.headers.get('Content-Type')?.startsWith('text/markdown'))
    throw new Error('Expected Markdown')
  return response.text()
}
