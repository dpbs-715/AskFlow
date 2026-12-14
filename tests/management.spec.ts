import { execFileSync, spawnSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

const env = {
  ...process.env,
  ASKFLOW_ENDPOINT: 'http://127.0.0.1:5183',
  ASKFLOW_API_KEY: 'test-only-local-key',
}
const main = 'apps/cli/src/main.ts'
const cli = (...args: string[]) =>
  execFileSync(process.execPath, [main, ...args], { env, encoding: 'utf8' })

test('publish, compare, confirm, export and append without changing the share link', async ({
  page,
  context,
}) => {
  const { flowId, shareUrl } = JSON.parse(cli('publish', 'examples/purchase-review.json'))
  expect(JSON.parse(cli('list'))).toContainEqual(expect.objectContaining({ flowId }))
  await page.goto(shareUrl)
  await page.getByRole('textbox', { name: 'Nickname or name' }).fill('Buyer')
  await page.getByRole('button', { name: 'Start answering' }).click()
  const first = page.getByRole('article').first()
  await first.getByRole('radio').nth(1).check()
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  await first.getByRole('button', { name: 'Add a note' }).click()
  await first.getByRole('textbox', { name: 'Note' }).fill('Same contract only')
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  const stale = await context.newPage()
  await stale.goto(shareUrl)
  const old = stale.getByRole('article').first()
  await old.getByRole('button', { name: 'Edit my answer' }).click()
  const report = JSON.parse(cli('results', flowId))
  const item = report.questions[0]
  const reply = item.responses[0]
  const q = item.question.id
  expect(item.confirmation).toBeNull()
  expect(reply.selectedLabels).toEqual(['Track the additives separately'])
  const confirmed = JSON.parse(
    cli(
      'confirm',
      flowId,
      '--question',
      q,
      '--participant',
      reply.participantId,
      '--question-revision',
      String(item.questionRevision),
      '--revision',
      String(reply.revision),
    ),
  )
  expect(confirmed.confirmed).toBe(true)
  await old.getByRole('radio').first().check()
  await expect(old.getByRole('status')).toContainText('read-only')
  await expect(old.getByRole('radio').first()).toBeChecked()
  await stale.close()
  const md = cli('results', flowId, '--format', 'markdown', '--confirmed-only')
  expect(md).toContain('Same contract only')
  expect(md).not.toContain('Where do we store')
  expect(JSON.parse(cli('results', flowId, '--pending')).questions).toHaveLength(5)
  expect(JSON.parse(cli('history', flowId, '--question', q)).decisions).toHaveLength(1)
  expect(JSON.parse(cli('status', flowId)).progress.confirmed).toBe(1)
  expect(JSON.parse(cli('append', flowId, 'examples/follow-up.json')).definitionRevision).toBe(2)
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(7)
  await expect(first.getByText('Confirmed decision')).toBeVisible()
  await expect(first.getByRole('button', { name: 'Edit my answer' })).toHaveCount(0)
  await expect(first.locator('.conclusion')).toContainText('Same contract only')
  await expect(first.locator('.conclusion')).toContainText('Track the additives separately')
  const denied = spawnSync(process.execPath, [main, 'close', flowId], { env, encoding: 'utf8' })
  expect(denied.status).toBe(1)
  expect(denied.stderr).toContain('required_pending')
  expect(denied.stderr).toContain('ownership')
  expect(JSON.parse(cli('close', flowId, '--allow-pending')).status).toBe('closed')
  await page.reload()
  await expect(page.getByText('This review is closed. Answers are read-only.')).toBeVisible()
  expect(JSON.parse(cli('reopen', flowId)).status).toBe('open')
  await page.reload()
  await expect(first.getByText('Confirmed decision')).toBeVisible()
  expect(
    JSON.parse(cli('reopen', flowId, '--question', q, '--decision-revision', '1')).confirmed,
  ).toBe(false)
  await page.reload()
  await expect(first.getByRole('button', { name: 'Edit my answer' })).toBeVisible()
  await expect(first.getByText('Confirmed decision')).toHaveCount(0)
  await expect(first).toContainText('Same contract only')
})
