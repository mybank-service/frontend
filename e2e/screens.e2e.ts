import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { stateDir } from './state'

/**
 * Opens every screen in both colour modes at five widths and expects no sideways overflow, no
 * serious accessibility problem (axe; text contrast is one of its rules) and nothing refused by the
 * content security policy. The last one only says something when the production headers are in front.
 */
const widths = [1440, 1024, 768, 390, 320]
const themes = ['light', 'dark']

type Ids = Record<string, string>
/** A route of App.tsx, the address that shows it, and a step for what a visit alone does not show. */
interface Screen {
  route: string
  path: (ids: Ids) => string
  label?: string
  open?: (page: Page) => Promise<unknown>
}
const at = (route: string, path: Screen['path'] = () => route): Screen => ({ route, path })
/** The same screen after its form is sent with the values it starts with. */
const calculated = (screen: Screen): Screen => ({
  ...screen,
  label: '계산 결과',
  open: async (page) => {
    await page.getByRole('button', { name: '계산하기' }).click()
    await page.locator('.tool-rule-tag').waitFor({ timeout: 15_000 })
  },
})

const calculators = [
  'deposit',
  'savings',
  'loan',
  'dsr',
  'goal',
  'variable-loan',
  'rate-scenario',
  'account-plan',
  'real-rate',
]
const screens: Record<string, Screen[]> = {
  guest: [
    at('/'),
    {
      ...at('/'),
      label: '전체메뉴',
      open: (page) => page.getByRole('button', { name: '전체메뉴', exact: true }).click(),
    },
    at('/spending'),
    at('/cards'),
    at('/academy'),
    at('/about'),
    at('/guide'),
    at('/terms'),
    at('/privacy'),
    at('/notice'),
    at('/learn'),
    at('/learn/:slug', (ids) => `/learn/${ids.conceptSlug}`),
    at('/glossary'),
    at('/tools'),
    ...calculators.map((kind) => at('/tools/:kind', () => `/tools/${kind}`)),
    ...calculators.map((kind) => calculated(at('/tools/:kind', () => `/tools/${kind}`))),
    at('/strategy'),
    at('/bank-lab'),
    calculated(at('/bank-lab')),
    at('/login'),
    at('/login', () => '/login?mode=register'),
    at('/save'),
    at('/products'),
    at('/products/deposits'),
    at('/products/savings'),
    at('/products/deposits/:code', (ids) => `/products/deposits/${ids.depositCode}`),
    at('/products/savings/:code', (ids) => `/products/savings/${ids.savingsCode}`),
    at('/products/housing'),
    at('/products/youth'),
    at('/products/loans'),
    at('/products/:id', (ids) => `/products/${ids.productId}`),
    at('*', () => '/no-such-screen'),
  ],
  customer: [
    at('/'),
    at('/spending'),
    at('/my'),
    at('/account'),
    at('/strategy/saves'),
    at(
      '/strategy/saves/compare',
      (ids) => `/strategy/saves/compare?left=${ids.saveId}&right=${ids.otherSaveId}`,
    ),
    at('/strategy/saves/:id', (ids) => `/strategy/saves/${ids.saveId}`),
    at('/simulation'),
    at('/simulation/accounts/:id', (ids) => `/simulation/accounts/${ids.simAccountId}`),
    at('/simulation/history'),
    at('/simulation/history/:id', (ids) => `/simulation/history/${ids.closedSandboxId}`),
    at('/applications/:id', (ids) => `/applications/${ids.applicationId}`),
    {
      ...at('/applications/:id', (ids) => `/applications/${ids.decidedApplicationId}`),
      label: '승인 결과',
    },
    {
      ...at('/applications/:id', (ids) => `/applications/${ids.rejectedApplicationId}`),
      label: '거절 결과',
    },
    at('/loans/:id', (ids) => `/loans/${ids.loanId}`),
  ],
  reviewer: [
    at('/staff'),
    at('/staff/dashboard'),
    at('/staff/reviews'),
    at('/staff/reviews/:id', (ids) => `/staff/reviews/${ids.applicationId}`),
    at('/staff/loans'),
    at('/staff/loans/:id', (ids) => `/staff/loans/${ids.loanId}`),
  ],
  admin: [
    at('/admin/products'),
    at('/admin/audit'),
    at('/admin/products/new'),
    at('/admin/products/:id', (ids) => `/admin/products/${ids.productId}`),
    at(
      '/admin/products/:id/policies/new',
      (ids) => `/admin/products/${ids.productId}/policies/new`,
    ),
  ],
}
/** Routes that only send the reader on to a screen above. */
const redirects = ['/admin']

test('every route of App.tsx is in the sweep', () => {
  const routes = [...readFileSync('src/App.tsx', 'utf8').matchAll(/path="([^"]+)"/g)].map(
    (match) => match[1],
  )
  const swept = Object.values(screens)
    .flat()
    .map((screen) => screen.route)
  expect(routes.filter((route) => !swept.includes(route) && !redirects.includes(route))).toEqual([])
})

for (const [role, list] of Object.entries(screens))
  test.describe(role, () => {
    if (role !== 'guest') test.use({ storageState: `${stateDir}/${role}.json` })
    list.forEach((screen, index) => {
      test(`${index + 1} ${screen.route} ${screen.label ?? ''}`, async ({ page }) => {
        const ids: Ids = JSON.parse(readFileSync(`${stateDir}/ids.json`, 'utf8'))
        const path = screen.path(ids)
        const problems: string[] = []
        page.on('console', (message) => {
          if (message.text().includes('Content Security Policy'))
            problems.push(`${role} ${path}: ${message.text()}`)
        })
        await page.goto(path)
        for (const theme of themes) {
          await page.evaluate((value) => localStorage.setItem('theme', value), theme)
          for (const width of widths) {
            await page.setViewportSize({ width, height: 900 })
            await page.goto(path)
            await page.waitForLoadState('networkidle')
            await screen.open?.(page)
            const where = `${role} ${path} ${screen.label ?? ''} ${theme} ${width}`
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            )
            if (overflow > 0) problems.push(`${where}: 가로로 ${overflow}px 넘침`)
            const { violations } = await new AxeBuilder({ page }).analyze()
            for (const violation of violations)
              if (violation.impact === 'serious' || violation.impact === 'critical')
                for (const node of violation.nodes) {
                  const data = node.any[0]?.data
                  const colours = data?.contrastRatio
                    ? ` ${data.fgColor} on ${data.bgColor} = ${data.contrastRatio}`
                    : ''
                  problems.push(`${where}: ${violation.id} ${node.target.join(' ')}${colours}`)
                }
          }
        }
        expect(problems).toEqual([])
      })
    })
  })
