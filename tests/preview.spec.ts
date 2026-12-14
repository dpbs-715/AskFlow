import { expect, test } from '@playwright/test'

function jsonFile(source: string) {
  return { name: 'review.json', mimeType: 'application/json', buffer: Buffer.from(source) }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(6)
})

test('recommendations are not selections and discussion requires explicit resolution', async ({
  page,
}) => {
  const first = page.getByRole('article').first()
  const recommended = first.getByRole('radio', { name: /Recommended/ })
  await expect(recommended).not.toBeChecked()
  await first.getByRole('button', { name: 'Flag for discussion' }).click()
  const resolve = first.getByRole('button', { name: 'Resolve discussion' })
  await expect(resolve).toBeDisabled()
  await first.getByRole('button', { name: 'Add a note' }).click()
  const note = first.getByRole('textbox', { name: 'Note' })
  await note.fill('Same owner only.')
  await expect(resolve).toBeDisabled()
  await recommended.check()
  await expect(first.getByRole('status')).toHaveText('For discussion')
  await first.getByRole('radio', { name: 'Other answer' }).check()
  await expect(recommended).not.toBeChecked()
  await expect(resolve).toBeDisabled()
  await first.getByRole('textbox', { name: 'Your alternative' }).fill('Hold for inspection')
  await expect(note).toHaveValue('Same owner only.')
  await resolve.click()
  await expect(first.getByRole('status')).toHaveText('Answered')
  await page.reload()
  await expect(first.getByRole('radio', { checked: true })).toHaveCount(0)
})

test('multiple choice, custom answers, and text update the shared section index', async ({
  page,
  isMobile,
}) => {
  const second = page.getByRole('article').nth(1)
  await second.getByRole('checkbox').nth(0).check()
  await second.getByRole('checkbox').nth(1).check()
  await expect(second.getByRole('checkbox', { checked: true })).toHaveCount(2)
  await second.getByRole('checkbox', { name: /Other answer/ }).check()
  await expect(second.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await expect(second.getByRole('status')).toHaveCount(0)
  await second.getByRole('checkbox').nth(0).check()
  await expect(second.getByRole('textbox')).toHaveCount(0)
  const third = page.getByRole('article').nth(2)
  await third.getByRole('textbox').fill('   ')
  await expect(third.getByRole('status')).toHaveCount(0)
  await third.getByRole('textbox').fill('The supplier')
  await third.getByRole('button', { name: 'Flag for discussion' }).click()
  const nav = page.getByRole('navigation')
  if (isMobile) {
    await expect(nav).toBeHidden()
    await page.getByRole('button', { name: /Sections/ }).click()
  }
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '2')
  await expect(nav.getByRole('link', { name: /Receiving materials/ })).toContainText('2 / 3')
  await expect(nav.getByRole('link', { name: /Question 3:.*For discussion/ })).toBeVisible()
  await nav.getByRole('link', { name: /Question 4:/ }).click()
  if (isMobile) await expect(nav).toBeHidden()
  await expect(page.getByRole('table')).toBeInViewport()
  await expect(page.getByRole('article').nth(3).getByRole('heading')).toBeInViewport()
})

test('invalid files preserve the current draft; a valid replacement cannot inject markup or carry over answers', async ({
  page,
}) => {
  const first = page.getByRole('article').first()
  await first.getByRole('radio').first().check()
  const picker = page.locator('input[type=file]')
  await picker.setInputFiles(jsonFile('{'))
  await expect(page.getByRole('alert')).toContainText('Invalid JSON')
  await picker.setInputFiles(jsonFile('{"schemaVersion":2}'))
  await expect(page.getByRole('alert')).toContainText('Expected schemaVersion 1')
  await expect(first.getByRole('radio').first()).toBeChecked()
  const replacement = jsonFile(
    JSON.stringify({
      schemaVersion: 1,
      title: 'New questions',
      description:
        '<img src=x onerror=alert(1)> ![image](https://example.org/x) [click](javascript:alert(1))',
      sections: [
        {
          id: 'receiving',
          title: 'Overview',
          questions: [{ type: 'text', id: 'extra-delivery', title: 'Owner?' }],
        },
      ],
    }),
  )
  page.once('dialog', (dialog) => dialog.dismiss())
  await picker.setInputFiles(replacement)
  await expect(first.getByRole('radio').first()).toBeChecked()
  page.once('dialog', (dialog) => dialog.accept())
  await picker.setInputFiles(replacement)
  await expect(page.getByRole('heading', { name: 'New questions' })).toBeVisible()
  await expect(page.locator('main img, main a')).toHaveCount(0)
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(first.getByRole('textbox')).toBeEmpty()
  await expect(first.getByRole('status')).toHaveCount(0)
})
