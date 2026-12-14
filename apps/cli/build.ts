import { chmod, copyFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import pkg from './package.json' with { type: 'json' }

const root = import.meta.dirname
const outDir = resolve(root, 'dist')

// Only the generated directory is publishable. Bundle the private workspace packages.
await build({
  root,
  configFile: false,
  envDir: false,
  ssr: { noExternal: true },
  build: {
    ssr: 'src/main.ts',
    target: 'node24',
    outDir,
    license: { fileName: 'THIRD-PARTY.md' },
    rolldownOptions: { output: { codeSplitting: false, entryFileNames: 'askflow.js' } },
  },
})
await chmod(resolve(outDir, 'askflow.js'), 0o755)
await build({
  root: resolve(root, '../web'),
  envDir: false,
  base: './',
  build: {
    assetsInlineLimit: 0,
    outDir: resolve(outDir, 'preview'),
    emptyOutDir: false,
    license: { fileName: 'THIRD-PARTY.md' },
  },
})

const manifest = {
  name: pkg.name,
  version: pkg.version,
  description: 'Validate, preview, publish and compare structured reviews with AskFlow.',
  license: 'MIT',
  repository: {
    type: 'git',
    url: 'git+https://github.com/dpbs-715/AskFlow.git',
    directory: 'apps/cli',
  },
  type: 'module',
  engines: { node: '>=24' },
  bin: { askflow: 'askflow.js' },
  files: ['askflow.js', 'preview', 'THIRD-PARTY.md'],
  publishConfig: { access: 'public' },
}
await copyFile(resolve(root, '../../LICENSE'), resolve(outDir, 'LICENSE'))
await copyFile(resolve(root, 'README.md'), resolve(outDir, 'README.md'))
await writeFile(resolve(outDir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
