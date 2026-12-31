import { expect, test, type Page } from '@playwright/test'

const mode = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme)
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)

test.describe('a device set to dark', () => {
  test.use({ colorScheme: 'dark' })

  test('decides the mode until the reader chooses, and the choice is remembered', async ({
    page,
  }) => {
    await page.goto('/about')
    expect(await mode(page)).toBe('dark')
    await page.getByRole('button', { name: '라이트 모드' }).click()
    expect(await mode(page)).toBe('light')
    await page.reload()
    expect(await mode(page)).toBe('light')
    await page.getByRole('button', { name: '다크 모드' }).click()
    await page.goto('/tools')
    expect(await mode(page)).toBe('dark')
  })

  test('is dark before the app script runs, so the page does not flash', async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/assets/*.js', async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/about', { waitUntil: 'commit' })
    await page.waitForFunction(() => document.styleSheets.length > 0 && document.body)
    expect(await page.locator('#app').innerHTML()).toBe('')
    expect(await mode(page)).toBe('dark')
    expect(await background(page)).toBe('rgb(18, 27, 37)')
    release()
    await expect(page.getByRole('button', { name: '라이트 모드' })).toBeVisible()
  })
})

test('a device set to light starts light', async ({ page }) => {
  await page.goto('/about')
  expect(await mode(page)).toBe('light')
  expect(await background(page)).toBe('rgb(255, 255, 255)')
})
