/// <reference types="vite/types/importMeta.d.ts" />
import { readdir, readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { FlowDefinition } from '@askflow/contracts'

const host = '127.0.0.1'

// The npm CLI ships a static build. Source checkouts build in memory on demand.
async function previewFiles() {
  const files = new Map<string, string | Uint8Array>()
  if (import.meta.env?.SSR) {
    const dir = new URL('./preview/', import.meta.url)
    files.set('index.html', await readFile(new URL('index.html', dir), 'utf8'))
    for (const name of await readdir(new URL('assets/', dir))) {
      files.set(`assets/${name}`, await readFile(new URL(`assets/${name}`, dir)))
    }
  } else {
    const { build } = await import('vite')
    const bundle = await build({
      root: import.meta.dirname,
      envDir: false,
      logLevel: 'error',
      base: './',
      build: { write: false, assetsInlineLimit: 0 },
    })
    if (!('output' in bundle)) throw new Error('Expected one static web build.')
    for (const file of bundle.output) {
      files.set(file.fileName, file.type === 'chunk' ? file.code : file.source)
    }
  }
  return files
}

// Serve only this build, not the source tree or the directory containing the input file.
export async function startPreview(flow: FlowDefinition) {
  const bundle = await previewFiles()
  const html = bundle.get('index.html')
  if (typeof html !== 'string') throw new Error('Missing local preview page.')
  const source = JSON.stringify(flow).replaceAll('<', '\\u003c')
  const script = `<script id="local-definition" type="application/json">${source}</script>`
  const prefix = `/${crypto.randomUUID()}/`
  const files = new Map<string, { type: string; body: string | Uint8Array }>()
  files.set(prefix, {
    type: 'text/html; charset=utf-8',
    body: html.replace('</head>', () => `${script}</head>`),
  })
  for (const [name, body] of bundle) {
    const path = prefix + name
    if (name.endsWith('.js')) files.set(path, { type: 'text/javascript; charset=utf-8', body })
    else if (name.endsWith('.css')) files.set(path, { type: 'text/css; charset=utf-8', body })
    else if (name.endsWith('.svg')) files.set(path, { type: 'image/svg+xml; charset=utf-8', body })
    else if (name.endsWith('.woff2')) files.set(path, { type: 'font/woff2', body })
    else if (name.endsWith('.woff')) files.set(path, { type: 'font/woff', body })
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
