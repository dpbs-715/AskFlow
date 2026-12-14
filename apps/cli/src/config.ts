import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { endpointSchema } from '@askflow/contracts'

const directory = join(homedir(), '.askflow')
const configFile = join(directory, 'config.json')
const keys = join(directory, 'keys')

// A saved management key must never follow an endpoint change to another origin.
function keyFile(endpoint: string) {
  return join(keys, `${createHash('sha256').update(endpoint).digest('hex')}.key`)
}

function origin(input: unknown) {
  const parsed = endpointSchema.safeParse(input)
  if (!parsed.success)
    throw new Error(
      'Use an HTTPS service URL or a loopback URL, without a path, credentials, query, or fragment.',
    )
  return parsed.data
}

async function privateDirectory(path: string) {
  await mkdir(path, { mode: 0o700, recursive: true })
  const info = await lstat(path)
  if (
    !info.isDirectory() ||
    (process.getuid && (info.uid !== process.getuid() || info.mode & 0o022))
  ) {
    throw new Error(`Use a private directory owned by your account: ${path}`)
  }
}

async function replaceFile(path: string, value: string) {
  const temporary = `${path}.${randomUUID()}.tmp`
  await writeFile(temporary, value, { flag: 'wx', mode: 0o600 })
  try {
    await rename(temporary, path)
  } catch (error) {
    await unlink(temporary)
    throw error
  }
}

async function readOptional(path: string) {
  try {
    const info = await lstat(path)
    if (
      !info.isFile() ||
      (process.getuid && (info.uid !== process.getuid() || info.mode & 0o077))
    ) {
      throw new Error(
        'AskFlow configuration must be a private regular file owned by your account (mode 600).',
      )
    }
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

async function promptEndpoint() {
  const lines = createInterface({
    input: process.stdin,
    output: process.stderr,
    terminal: !!process.stdin.isTTY,
  })
  try {
    process.stderr.write('AskFlow service URL (e.g. https://ask.example.com): ')
    for await (const line of lines) return line.trim()
    throw new Error('A service URL is required. Run askflow init again or pass --endpoint URL.')
  } finally {
    lines.close()
  }
}

async function keyFromPipe() {
  if (process.stdin.isTTY)
    throw new Error(
      'Pipe the management key from a trusted source; do not type it into this terminal.',
    )
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    input += chunk
    if (input.length > 4096) throw new Error('Invalid management key.')
  }
  const key = input.trim()
  if (!key || /[\r\n\0]/.test(key))
    throw new Error('Expected one nonempty management key on stdin.')
  return key
}

export async function initialize(url?: string, saveKey = false) {
  if (saveKey && url === undefined) throw new Error('--key-stdin requires --endpoint URL.')
  const endpoint = origin(url?.trim() ?? (await promptEndpoint()))
  const key = saveKey ? await keyFromPipe() : undefined
  await privateDirectory(directory)
  if (key) {
    await privateDirectory(keys)
    await replaceFile(keyFile(endpoint), `${key}\n`)
  }
  await replaceFile(configFile, `${JSON.stringify({ endpoint }, null, 2)}\n`)
  console.log(`Saved AskFlow service URL: ${endpoint}`)
  if (process.env.ASKFLOW_ENDPOINT !== undefined) {
    console.error('ASKFLOW_ENDPOINT overrides the saved URL. Unset it to use the saved URL.')
  }
}

export async function activeEndpoint() {
  if (process.env.ASKFLOW_ENDPOINT !== undefined) {
    return { endpoint: origin(process.env.ASKFLOW_ENDPOINT), source: 'ASKFLOW_ENDPOINT' }
  }
  const contents = await readOptional(configFile)
  if (contents === undefined) throw new Error('Run askflow init or set ASKFLOW_ENDPOINT first.')
  try {
    return { endpoint: origin(JSON.parse(contents).endpoint), source: configFile }
  } catch {
    throw new Error('Invalid AskFlow configuration. Run askflow init again.')
  }
}

export async function managementConfig() {
  const { endpoint } = await activeEndpoint()
  const apiKey = (process.env.ASKFLOW_API_KEY ?? (await readOptional(keyFile(endpoint))))?.trim()
  if (!apiKey)
    throw new Error(
      'Set ASKFLOW_API_KEY for this service or use askflow init --endpoint URL --key-stdin.',
    )
  return { endpoint, apiKey }
}
