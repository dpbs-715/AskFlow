import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { expect, test } from '@playwright/test'

test('the CLI opens an isolated local snapshot without browser policy violations', async ({
  page,
}) => {
  const child = spawn(process.execPath, [
    'apps/cli/src/main.ts',
    'preview',
    'examples/purchase-review.json',
    '--language',
    'zh-CN',
  ])
  const lines = createInterface({ input: child.stdout })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  try {
    const { value: line } = await lines[Symbol.asyncIterator]().next()
    const url = line?.match(/^Local preview: (http:\/\/127\.0\.0\.1:\d+\/\S+)$/)?.[1]
    if (!url) throw new Error('The CLI did not return a local preview URL.')
    const response = await page.goto(url)
    expect(response?.headers()['content-security-policy']).not.toContain('unsafe-eval')
    await expect(page.getByRole('article')).toHaveCount(6)
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByText('Example', { exact: true })).toHaveCount(0)
    const first = page.getByRole('article').first()
    await first.getByRole('radio').first().check()
    await expect(first.getByRole('status')).toHaveText('Answered')
    await expect(first.getByRole('heading').locator('span')).toHaveCSS('white-space', 'nowrap')
    expect(errors).toEqual([])
  } finally {
    lines.close()
    child.kill()
  }
})
