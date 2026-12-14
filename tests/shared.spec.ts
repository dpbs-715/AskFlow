import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import zh from '../apps/web/src/i18n/zh-CN.json' with { type: 'json' }

const endpoint = 'http://127.0.0.1:5183'
function publish(language = 'en'): string {
  const output = execFileSync(
    process.execPath,
    ['apps/cli/src/main.ts', 'publish', 'examples/purchase-review.json', '--language', language],
    {
      encoding: 'utf8',
      env: { ...process.env, ASKFLOW_ENDPOINT: endpoint, ASKFLOW_API_KEY: 'test-only-local-key' },
    },
  )
  return JSON.parse(output).shareUrl
}

async function join(page: Page, name: string) {
  await page.getByRole('textbox', { name: 'Nickname or name' }).fill(name)
  await page.getByRole('button', { name: 'Start answering' }).click()
  await expect(page.getByRole('textbox', { name: 'Nickname or name' })).toHaveCount(0)
}

test('the language switch keeps preview edits, notes and discussion state', async ({ page }) => {
  await page.goto('/')
  const first = page.getByRole('article').first()
  await first.getByRole('radio').first().check()
  await first.getByRole('button', { name: 'Add a note' }).click()
  await first.getByRole('textbox', { name: 'Note' }).fill('Finance only')
  await first.getByRole('button', { name: 'Flag for discussion' }).click()
  await page.getByRole('button', { name: zh.language }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(first.getByRole('status')).toHaveText(zh.discussing)
  await expect(first.getByRole('textbox')).toHaveValue('Finance only')
  await expect(first.getByRole('radio').first()).toBeChecked()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(first.getByRole('status')).toHaveText('For discussion')
})

test('published reviews honor the default language and preserve the original question text', async ({
  page,
}) => {
  const url = publish('zh-CN')
  await page.goto(url)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page.getByRole('heading', { name: 'Purchase & processing review' })).toBeVisible()
  await expect(page.getByRole('button', { name: zh.viewOnly })).toBeVisible()
  await expect(page.getByRole('button', { name: zh.join })).toBeDisabled()
  await page.getByRole('textbox', { name: zh.nickname }).fill('Alex')
  await page.getByRole('button', { name: zh.join }).click()
  const first = page.getByRole('article').first()
  await first.getByRole('radio').nth(1).check()
  await expect(first.getByText(zh.saved, { exact: true })).toBeVisible()
  await first.getByRole('button', { name: zh.addNote }).click()
  await first.getByRole('textbox', { name: zh.note }).fill('Only for this contract')
  await expect(first.getByText(zh.saved, { exact: true })).toBeVisible()
  await page.reload()
  await expect(first).toContainText('Track the additives separately')
  await expect(first).toContainText('Only for this contract')
  await expect(first).toContainText('Alex')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('textbox', { name: 'Nickname or name' })).toHaveCount(0)
  await first.getByRole('button', { name: 'Edit my answer' }).click()
  await expect(first.getByRole('textbox', { name: 'Note' })).toHaveValue('Only for this contract')
  await first.getByRole('button', { name: 'Flag for discussion' }).click()
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  await first.getByRole('radio').first().check()
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(first).toContainText(zh.discussing)
  await expect(first).toContainText('Alex')
})

test('two profiles with the same name can answer the same question independently', async ({
  page,
  browser,
  isMobile,
}) => {
  const url = publish()
  const peer = await browser.newPage({ viewport: page.viewportSize(), isMobile })
  try {
    await Promise.all([page.goto(url), peer.goto(url)])
    await Promise.all([join(page, 'Alex'), join(peer, 'Alex')])
    const mine = page.getByRole('article').first()
    const theirs = peer.getByRole('article').first()
    await Promise.all([
      mine.getByRole('radio').first().check(),
      theirs.getByRole('radio').nth(1).check(),
    ])
    await expect(mine.getByText('Saved', { exact: true })).toBeVisible()
    await expect(theirs.getByText('Saved', { exact: true })).toBeVisible()
    await theirs.getByRole('button', { name: 'Add a note' }).click()
    await theirs.getByRole('textbox', { name: 'Note' }).fill('Keep the original receipt')
    await expect(theirs.getByText('Saved', { exact: true })).toBeVisible()
    await expect(mine.getByRole('list')).toHaveCount(0)
    await page.reload()
    const others = mine.getByRole('list')
    await expect(others).toContainText('Track the additives separately')
    await expect(others).toContainText('Keep the original receipt')
    await expect(others.getByRole('button')).toHaveCount(0)
    await mine.getByRole('button', { name: 'Edit my answer' }).click()
    await expect(mine.getByRole('radio').first()).toBeChecked()
    await mine.getByRole('radio').nth(2).check()
    await expect(mine.getByText('Saved', { exact: true })).toBeVisible()
    await peer.reload()
    await expect(theirs.getByRole('list')).toContainText('Create a new purchase order')
    await expect(theirs.getByRole('listitem')).toHaveCount(1)
    await theirs.getByRole('button', { name: 'Edit my answer' }).click()
    await expect(theirs.getByRole('radio').nth(1)).toBeChecked()
    await expect(theirs.getByRole('textbox', { name: 'Note' })).toHaveValue(
      'Keep the original receipt',
    )
  } finally {
    await peer.close()
  }
})

test('losing the browser cookie gives read-only access to previous answers, even with the same nickname', async ({
  page,
  context,
}) => {
  const url = publish()
  await page.goto(url)
  await join(page, 'Alex')
  const first = page.getByRole('article').first()
  await first.getByRole('radio').first().check()
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  const cookie = (await context.cookies()).find((c) => c.name === 'askflow_participant')
  expect(cookie?.httpOnly).toBe(true)
  expect(cookie?.sameSite).toBe('Strict')
  await context.clearCookies()
  await page.reload()
  await page.getByRole('button', { name: 'View only' }).click()
  await expect(first.getByRole('list')).toContainText('Alex')
  await expect(first.getByRole('radio').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Join to answer' }).click()
  await join(page, 'Alex')
  await expect(first.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(first.getByRole('button', { name: 'Edit my answer' })).toHaveCount(0)
  await expect(first.getByRole('listitem')).toHaveCount(1)
})

test('an old tab keeps its draft without silently replacing your newer answer', async ({
  page,
  context,
}) => {
  const url = publish()
  await page.goto(url)
  await join(page, 'Alex')
  const tab = await context.newPage()
  await tab.goto(url)
  const stale = tab.getByRole('article').first()
  await expect(stale.getByRole('radio').first()).toBeEnabled()
  const first = page.getByRole('article').first()
  await first.getByRole('radio').first().check()
  await expect(first.getByText('Saved', { exact: true })).toBeVisible()
  await stale.getByRole('radio').nth(1).check()
  await expect(stale.getByRole('status')).toContainText('another tab')
  await expect(stale.getByRole('radio').nth(1)).toBeChecked()
  await page.reload()
  await expect(first).toContainText('Add it to the original order')
})

test('a delayed response cannot mark a newer choice as saved', async ({ page }) => {
  const url = publish()
  await page.goto(url)
  await join(page, 'Alex')
  const arrived = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const versions: number[] = []
  await page.route('**/questions/extra-delivery/answer', async (route) => {
    versions.push(route.request().postDataJSON().expectedRevision)
    const response = await route.fetch()
    if (versions.length === 1) {
      arrived.resolve()
      await release.promise
    }
    await route.fulfill({ response })
  })
  const first = page.getByRole('article').first()
  try {
    await first.getByRole('radio').first().check()
    await arrived.promise
    await first.getByRole('radio').nth(1).check()
    await expect(first.getByRole('status')).toHaveText('Saving…')
    expect(versions).toEqual([0])
  } finally {
    release.resolve()
  }
  await expect(first.getByRole('status')).toHaveText('Saved')
  expect(versions).toEqual([0, 1])
  await page.reload()
  await expect(first).toContainText('Track the additives separately')
})

test('a failed response can be retried without losing newer text or creating extra history', async ({
  page,
}) => {
  const url = publish()
  await page.goto(url)
  await join(page, 'Alex')
  const keys: string[] = []
  await page.route('**/questions/ownership/answer', async (route) => {
    keys.push(route.request().headers()['idempotency-key']!)
    if (keys.length === 1) {
      await route.fetch()
      await route.abort()
      return
    }
    await route.continue()
  })
  const third = page.getByRole('article').nth(2)
  await third.getByRole('textbox').fill('Buyer')
  await expect(third.getByText(/Could not save/)).toBeVisible()
  await third.getByRole('textbox').fill('Supplier')
  await third.getByRole('button', { name: 'Retry' }).click()
  await expect(third.getByText('Saved', { exact: true })).toBeVisible()
  expect(keys).toHaveLength(3)
  expect(keys[0]).toBe(keys[1])
  expect(keys[2]).not.toBe(keys[1])
  const response = await page.request.get(`${endpoint}/api/v1/public/flows${new URL(url).pathname}`)
  const current = (await response.json()).answers[2]
  expect(current.revision).toBe(2)
  expect(current.answer.text).toBe('Supplier')
})

test('the service homepage accepts only local share links and invalid links disclose no questions', async ({
  page,
}) => {
  const url = publish()
  await page.goto(endpoint)
  const box = page.getByRole('textbox', { name: 'Share link or code' })
  await box.fill('https://example.org' + new URL(url).pathname)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await box.fill(url)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Purchase & processing review' })).toBeVisible()
  await page.getByRole('button', { name: 'View only' }).click()
  await expect(page.getByRole('article')).toHaveCount(6)
  await page.goto(endpoint + '/' + 'z'.repeat(32))
  await expect(page.getByRole('alert')).toContainText('invalid')
  await expect(page.getByRole('article')).toHaveCount(0)
})
