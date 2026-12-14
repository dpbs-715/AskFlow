import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { promisify } from 'node:util'

const main = resolve('apps/cli/src/main.ts')
const run = promisify(execFile)
function setup(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'askflow-cli-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home }
  delete env.ASKFLOW_API_KEY
  delete env.ASKFLOW_ENDPOINT
  const options = { cwd: home, env, encoding: 'utf8' as const, timeout: 10000 }
  return {
    options,
    file: join(home, '.askflow', 'config.json'),
    cli: (args: string[], input = '') =>
      spawnSync(process.execPath, [main, ...args], { ...options, input }),
  }
}

test('init asks for the URL first, stores the normalized origin outside projects, and supports overrides', (t) => {
  const { cli, options, file } = setup(t)
  assert.match(cli(['config']).stderr, /askflow init/)
  const first = cli(['init'], ' https://ask.example.com:443/ \n')
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stderr, /^AskFlow service URL/)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { endpoint: 'https://ask.example.com' })
  if (process.getuid) assert.equal(statSync(file).mode & 0o777, 0o600)
  for (const bad of [
    '',
    '/var/www/askflow/',
    'http://example.org',
    'https://person:pass@example.org',
    'https://example.org/path',
    'https://example.org/?token=private',
  ]) {
    const result = cli(['init'], `${bad}\n`)
    assert.equal(result.status, 1)
    assert.ok(!result.stderr.includes('private'))
    assert.equal(JSON.parse(cli(['config']).stdout).endpoint, 'https://ask.example.com')
  }
  assert.equal(cli(['init', '--endpoint', 'http://127.0.0.1:3000']).status, 0)
  options.env.ASKFLOW_ENDPOINT = 'https://override.example.com/'
  assert.equal(JSON.parse(cli(['config']).stdout).endpoint, 'https://override.example.com')
  options.env.ASKFLOW_ENDPOINT = 'http://unsafe.example.com'
  assert.equal(cli(['config']).status, 1)
  delete options.env.ASKFLOW_ENDPOINT
  assert.equal(JSON.parse(cli(['config']).stdout).endpoint, 'http://127.0.0.1:3000')
  writeFileSync(file, '{')
  assert.match(cli(['config']).stderr, /Invalid AskFlow configuration/)
  assert.equal(cli(['validate', resolve('examples/purchase-review.json')]).status, 0)
})

test('management calls use the saved origin and never forward a stored key to another endpoint', async (t) => {
  const { cli, options, file } = setup(t)
  const seen: (string | undefined)[] = []
  const server = createServer((req, res) => {
    assert.equal(req.url, '/api/v1/admin/flows')
    seen.push(req.headers.authorization)
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('[]')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const origin = `http://127.0.0.1:${address.port}`
  const secret = crypto.randomUUID()
  const init = cli(['init', '--endpoint', origin, '--key-stdin'], secret + '\n')
  assert.equal(init.status, 0, init.stderr)
  assert.ok(
    ![init.stdout, init.stderr, readFileSync(file, 'utf8'), cli(['config']).stdout].some((text) =>
      text.includes(secret),
    ),
  )
  const list = () => run(process.execPath, [main, 'list'], options)
  assert.deepEqual(JSON.parse((await list()).stdout), [])
  options.env.ASKFLOW_ENDPOINT = 'https://another.example.com'
  assert.match(cli(['list']).stderr, /ASKFLOW_API_KEY/)
  delete options.env.ASKFLOW_ENDPOINT
  const replacement = crypto.randomUUID()
  options.env.ASKFLOW_API_KEY = replacement
  await list()
  delete options.env.ASKFLOW_API_KEY
  assert.equal(cli(['init', '--endpoint', origin]).status, 0)
  await list()
  assert.deepEqual(seen, [`Bearer ${secret}`, `Bearer ${replacement}`, `Bearer ${secret}`])
  assert.equal(cli(['init', '--key-stdin'], secret).status, 1)
  assert.equal(cli(['init', '--endpoint', origin, '--key-stdin'], 'a\nb').status, 1)
})

test('the bundled skill examples follow the CLI contracts', async () => {
  const { parseDefinition, appendFileSchema } = await import('@askflow/contracts')
  const source = readFileSync('skills/askflow/references/authoring.md', 'utf8')
  const [whole, patch] = [...source.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => match[1])
  assert.ok(whole && patch)
  const definition = parseDefinition(whole)
  const followUp = appendFileSchema.parse(JSON.parse(patch))
  assert.equal(definition.sections[0]?.id, followUp.sectionId)
})
