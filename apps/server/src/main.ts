import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { endpointSchema } from '@askflow/contracts'
import { createApp } from './app.ts'
import { openDatabase } from './storage/database.ts'

function start() {
  const apiKey = process.env.ASKFLOW_API_KEY?.trim()
  if (!apiKey) throw new Error('Set ASKFLOW_API_KEY before starting AskFlow.')
  const hostname = process.env.ASKFLOW_HOST ?? '127.0.0.1'
  if (hostname !== '127.0.0.1' && hostname !== '0.0.0.0') throw new Error('Invalid ASKFLOW_HOST.')
  const port = Number(process.env.ASKFLOW_PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid ASKFLOW_PORT.')
  const endpoint = endpointSchema.safeParse(
    process.env.ASKFLOW_ENDPOINT ?? `http://127.0.0.1:${port}`,
  )
  if (!endpoint.success) throw new Error('Invalid ASKFLOW_ENDPOINT. Use HTTPS or a loopback URL.')
  const index = fileURLToPath(import.meta.resolve('@askflow/web/index.html'))
  if (!existsSync(index)) throw new Error('Run pnpm build before starting AskFlow.')
  const path = process.env.ASKFLOW_DB_PATH ?? join(homedir(), '.askflow', 'askflow.sqlite')
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = openDatabase(path)
  const app = createApp({ apiKey, db, endpoint: endpoint.data, webRoot: dirname(index) })
  const server = serve({ fetch: app.fetch, hostname, port }, () => {
    console.log(`AskFlow listening on http://${hostname}:${port}`)
  })
  const stop = () => server.close(() => db.close())
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

try {
  start()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'AskFlow failed to start.')
  process.exitCode = 1
}
