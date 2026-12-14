import { once } from 'node:events'
import { createServer } from 'node:http'
import { build } from 'vite'
import type { FlowDefinition } from '@askflow/contracts'

const host = '127.0.0.1'

// Serve only this build, not the source tree or the directory containing the input file.
export async function startPreview(flow: FlowDefinition) {
  const bundle = await build({
    root: import.meta.dirname,
    envFile: false,
    logLevel: 'error',
    base: './',
    build: { write: false, assetsInlineLimit: 0 },
    plugins: [
      {
        name: 'askflow-local-definition',
        transformIndexHtml() {
          return [
            {
              tag: 'script',
              attrs: { id: 'local-definition', type: 'application/json' },
              children: JSON.stringify(flow).replaceAll('<', '\\u003c'),
              injectTo: 'head',
            },
          ]
        },
      },
    ],
  })
  if (!('output' in bundle)) throw new Error('Expected one static web build.')

  const prefix = `/${crypto.randomUUID()}/`
  const files = new Map<string, { type: string; body: string | Uint8Array }>()
  for (const file of bundle.output) {
    const path = prefix + file.fileName
    if (file.type === 'chunk')
      files.set(path, { type: 'text/javascript; charset=utf-8', body: file.code })
    else if (file.fileName === 'index.html')
      files.set(prefix, { type: 'text/html; charset=utf-8', body: file.source })
    else if (file.fileName.endsWith('.css'))
      files.set(path, { type: 'text/css; charset=utf-8', body: file.source })
    else if (file.fileName.endsWith('.svg'))
      files.set(path, { type: 'image/svg+xml; charset=utf-8', body: file.source })
    else if (file.fileName.endsWith('.woff2'))
      files.set(path, { type: 'font/woff2', body: file.source })
    else if (file.fileName.endsWith('.woff'))
      files.set(path, { type: 'font/woff', body: file.source })
  }

  const server = createServer((request, response) => {
    const file = files.get(request.url ?? '')
    if (!file || request.method !== 'GET' || request.headers.host !== origin.host) {
      response.writeHead(404).end()
      return
    }
    response
      .writeHead(200, {
        'Content-Type': file.type,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      })
      .end(file.body)
  })
  server.listen(0, host)
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No local preview port available.')
  const origin = new URL(`http://${host}:${address.port}`)
  return { url: new URL(prefix, origin).href, server }
}
