import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { startPreview } from '@askflow/web/preview'
import { flowDefinitionSchema } from '@askflow/contracts'

function cli(...args: string[]) {
  return spawnSync(process.execPath, ['apps/cli/src/main.ts', ...args], {
    encoding: 'utf8',
    timeout: 10000,
  })
}

test('local validation accepts the repository example and rejects invalid input before preview', () => {
  const valid = cli('validate', 'examples/purchase-review.json')
  assert.equal(valid.status, 0, valid.stderr)
  assert.match(valid.stdout, /Sections: 2. Questions: 6/)
  const invalid = cli('preview', 'package.json')
  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr, /schemaVersion/)
  assert.equal(cli('validate').status, 1)
})

test('the temporary preview serves a single safe snapshot, not the workspace', async (t) => {
  const flow = flowDefinitionSchema.parse({
    schemaVersion: 1,
    title: 'Delivery </script><img src=x> $&',
    sections: [
      { id: 'first', title: 'First', questions: [{ id: 'owner', title: 'Owner?', type: 'text' }] },
    ],
  })
  const { url, server } = await startPreview(flow)
  t.after(() => server.close())
  assert.equal(new URL(url).hostname, '127.0.0.1')
  const response = await fetch(url)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('access-control-allow-origin'), null)
  const html = await response.text()
  assert.ok(!html.includes('<img src=x>'))
  const source = html.match(
    /<script id="local-definition" type="application\/json">(.*?)<\/script>/s,
  )?.[1]
  assert.ok(source)
  assert.deepEqual(JSON.parse(source), flow)
  for (const [, asset] of html.matchAll(/(?:src|href)="(\.\/assets\/[^" ]+)"/g)) {
    assert.ok(asset)
    const response = await fetch(new URL(asset, url))
    assert.equal(response.status, 200, asset)
  }
  for (const path of ['/', '/package.json', './package.json', './src/main.ts']) {
    assert.equal((await fetch(new URL(path, url))).status, 404)
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 404)
})
