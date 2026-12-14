import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

test('the npm tarball installs offline and previews a file outside the workspace', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'askflow-package-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  execFileSync(process.execPath, ['build.ts'], { cwd: import.meta.dirname })
  const options = { cwd, encoding: 'utf8' as const, timeout: 15000 }
  const npm = (...args: string[]) =>
    execFileSync('npm', [...args, '--offline', '--cache=./cache', '--silent'], options)
  const archive = npm('pack', join(import.meta.dirname, 'dist')).trim()
  npm('install', '--prefix=.', '--ignore-scripts', '--no-audit', '--no-fund', './' + archive)

  const cli = join(cwd, 'node_modules/@askflow/cli/askflow.js')
  const example = resolve('examples/purchase-review.json')
  const output = execFileSync(process.execPath, [cli, 'validate', example], options)
  assert.match(output, /Sections: 2. Questions: 6/)

  const preview = spawn(process.execPath, [cli, 'preview', example], options)
  try {
    let output = ''
    for await (const chunk of preview.stdout) {
      output += chunk
      if (output.includes('\n')) break
    }
    const url = output.match(/Local preview: (http:\/\/127\.0\.0\.1:\d+\/\S+)/)?.[1]
    assert.ok(url, output)
    const html = await (await fetch(url)).text()
    assert.match(html, /id="local-definition"/)
    const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)]
    assert.ok(assets.length > 0)
    for (const [, asset] of assets) {
      assert.ok(asset)
      assert.equal((await fetch(new URL(asset, url))).status, 200, asset)
    }
  } finally {
    preview.kill()
  }
})
