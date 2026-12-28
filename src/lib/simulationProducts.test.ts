import { afterEach, describe, expect, it, vi } from 'vitest'
import { destinationAfterAuthentication } from './navigation'
import type { SavingsProduct } from './savingsProducts'
import type { SimAccount } from './simulation'
import {
  accountRate,
  fetchOpenCatalog,
  housingProduct,
  lostFullPayment,
  nextHousingRate,
  openRequest,
  openableProducts,
  preferentialGuide,
  remaining,
  wantedProduct,
  wantedSearch,
  type HousingTerms,
} from './simulationProducts'

const base: SavingsProduct = {
  code: 'SAV_BASIC',
  category: 'SAVINGS',
  name: 'MyBank 정기적금',
  payment: 'FIXED',
  terms: [6, 12].map((months) => ({
    months,
    baseRate: '3.000',
    maxRate: '3.000',
    simulationCode: `IS_${months}`,
  })),
  preferentials: [],
  amount: { basis: 'MONTHLY', min: 10000, max: 10000000, unit: 10000 },
  age: null,
}
const youth: SavingsProduct = {
  ...base,
  code: 'SAV_YOUTH',
  terms: [12, 24].map((months) => ({
    months,
    baseRate: '3.000',
    maxRate: '4.500',
    simulationCode: null,
  })),
  preferentials: [{ code: 'YOUTH', rate: '0.500' }],
  age: { min: 19, max: 34 },
}
const parking: SavingsProduct = {
  ...base,
  code: 'PARKING',
  category: 'PARKING',
  payment: 'ANYTIME',
  terms: [{ months: null, baseRate: '2.000', maxRate: '2.000', simulationCode: 'PARKING' }],
  amount: null,
}
const policy: HousingTerms = {
  checkedOn: '2026-12-28',
  deposit: { minMonthly: 20000, maxMonthly: 500000, nationalMonthlyCap: 250000 },
  rates: [
    { overMonths: 0, general: '0.000' },
    { overMonths: 1, general: '2.300' },
    { overMonths: 12, general: '2.800' },
    { overMonths: 24, general: '3.100' },
  ],
}
const housing = housingProduct(policy)
const account: SimAccount = {
  id: 'a1',
  kind: 'INSTALLMENT_SAVINGS',
  productCode: 'SAV_SHORT',
  name: 'MyBank 반년 적금 6개월',
  annualRate: '2.000',
  appliedRate: '4.000',
  preferentials: [{ code: 'FULL_PAYMENT', rate: '2.000', status: 'PENDING' }],
  termMonths: 6,
  openedOn: '2026-12-28',
  maturityDate: '2027-06-28',
  monthlyAmount: 300000,
  paidCount: 1,
  missedCount: 0,
  balance: 300000,
  status: 'ACTIVE',
  closedOn: null,
}
const openHousing: SimAccount = { ...account, kind: 'HOUSING_SUBSCRIPTION', productCode: 'HOUSING' }

describe('product chosen in the address', () => {
  const products = [base, youth, housing]
  const pick = (search: string) => {
    const found = wantedProduct(products, search)
    return found && [found.product.code, found.term.months]
  }
  it('finds products by simulation code, catalog code and housing', () => {
    expect(pick('?product=IS_6&term=6')).toEqual(['SAV_BASIC', 6])
    expect(pick('?product=SAV_YOUTH&term=24')).toEqual(['SAV_YOUTH', 24])
    expect(pick('?product=HOUSING')).toEqual(['HOUSING', null])
  })
  it('ignores unknown products and falls back to a term on offer', () => {
    expect(pick('?product=PARKING')).toBeNull()
    expect(pick('?product=NOPE&term=12')).toBeNull()
    expect(pick('?term=12')).toBeNull()
    expect(pick('?product=SAV_YOUTH&term=99')).toEqual(['SAV_YOUTH', 12])
  })
  it('fills in only an amount the product can take', () => {
    const amount = (value: string) =>
      wantedProduct(products, `?product=IS_12&term=12&amount=${value}`)?.amount
    expect(amount('300000')).toBe('300,000')
    for (const value of ['', 'abc', '-300000', '1.5', '1e5', '305000', '9000', '10010000'])
      expect(amount(value), value).toBe('')
    expect(wantedProduct(products, '?product=IS_12&term=12')?.amount).toBe('')
  })
  it('survives a sign-in and the start of a sandbox', () => {
    const address = '/simulation?product=SAV_YOUTH&term=24&amount=300000'
    for (const registering of [false, true])
      expect(destinationAfterAuthentication(address, 'CUSTOMER', registering)).toBe(address)
    expect(wantedSearch('?initialCash=1&product=SAV_YOUTH&term=24&amount=300000')).toBe(
      '?product=SAV_YOUTH&term=24&amount=300000',
    )
    expect(wantedSearch('?initialCash=1&term=24')).toBe('')
  })
})

describe('join request', () => {
  it('keeps the old body for rate-table codes and housing', () => {
    expect(openRequest(base, base.terms[1], 300000, false)).toEqual({
      productCode: 'IS_12',
      amount: 300000,
    })
    expect(openRequest(housing, housing.terms[0], 250000, false)).toEqual({
      productCode: 'HOUSING',
      amount: 250000,
    })
  })
  it('sends the term, and the age confirmation only where it is asked', () => {
    expect(openRequest(youth, youth.terms[1], 300000, true)).toEqual({
      productCode: 'SAV_YOUTH',
      amount: 300000,
      termMonths: 24,
      youth: true,
    })
    expect(openRequest({ ...youth, age: null }, youth.terms[0], 10000, false)).toEqual({
      productCode: 'SAV_YOUTH',
      amount: 10000,
      termMonths: 12,
    })
  })
})

describe('products on offer', () => {
  afterEach(() => vi.unstubAllGlobals())
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const serve = (routes: Record<string, () => Response>) =>
    vi.stubGlobal('fetch', (url: string) =>
      Promise.resolve(routes[url.replace('/api/v1', '')]?.() ?? json({}, 404)),
    )

  it('leaves out parking, and new products on a server that cannot open them', () => {
    const items = [parking, base, youth]
    expect(openableProducts(items, true).map(({ code }) => code)).toEqual([
      'SAV_BASIC',
      'SAV_YOUTH',
    ])
    expect(openableProducts(items, false).map(({ code }) => code)).toEqual(['SAV_BASIC'])
  })
  it('adds the housing account with the limits of the policy response', async () => {
    serve({
      '/savings-products': () => json({ items: [parking, youth] }),
      '/policy-products/housing-subscription': () => json(policy),
    })
    const result = await fetchOpenCatalog(true)
    expect(result.products.map(({ code }) => code)).toEqual(['SAV_YOUTH', 'HOUSING'])
    expect(result.products[1].amount).toMatchObject({ min: 20000, max: 500000 })
    expect(result.housingFailed).toBe(false)
  })
  it('still offers the savings when the housing policy fails', async () => {
    serve({ '/savings-products': () => json({ items: [youth] }) })
    const result = await fetchOpenCatalog(true)
    expect(result.products).toHaveLength(1)
    expect(result.housingFailed).toBe(true)
  })
  it('uses the rate table on a server without the catalog', async () => {
    const row = (code: string, kind: string, termMonths: number) => ({
      code,
      kind,
      termMonths,
      annualRate: '3.000',
      minAmount: 100000,
      maxAmount: 1000000000,
    })
    serve({
      '/calculators/rules': () =>
        json({
          products: [
            row('TD_6', 'TIME_DEPOSIT', 6),
            row('TD_12', 'TIME_DEPOSIT', 12),
            row('IS_12', 'INSTALLMENT_SAVINGS', 12),
          ],
        }),
    })
    const { products } = await fetchOpenCatalog(false)
    expect(products.map(({ code, terms }) => [code, terms.map((term) => term.months)])).toEqual([
      ['DEP_BASIC', [6, 12]],
      ['SAV_BASIC', [12]],
    ])
  })
  it('reports a server failure instead of hiding products', async () => {
    serve({ '/savings-products': () => json({ code: 'HTTP_500' }, 500) })
    await expect(fetchOpenCatalog(true)).rejects.toMatchObject({ status: 500 })
  })
})

describe('conditions before joining', () => {
  const guide = (code: string, accounts: SimAccount[] = [], monthlyIncome = 3000000) =>
    preferentialGuide({ code, rate: '0.500' }, { accounts, monthlyIncome })
  it('judges the pay at the 500,000 won boundary', () => {
    expect(guide('SALARY_TRANSFER', [], 500000).label).toBe('받아요')
    expect(guide('SALARY_TRANSFER', [], 499999).label).toBe('못 받아요')
  })
  it('counts closed savings but not housing against the first deal', () => {
    expect(guide('FIRST_DEAL', [openHousing]).label).toBe('받아요')
    expect(guide('FIRST_DEAL', [{ ...account, status: 'CLOSED_EARLY' }]).label).toBe('못 받아요')
  })
  it('asks for an active housing account and says what it adds', () => {
    expect(guide('HOUSING_ACCOUNT').reason).toContain('0.5%p를 더 받아요')
    expect(guide('HOUSING_ACCOUNT', [{ ...openHousing, status: 'CLOSED' }]).label).toBe('못 받아요')
    expect(guide('HOUSING_ACCOUNT', [openHousing]).label).toBe('받아요')
  })
  it('explains the card and leaves the rest open', () => {
    expect(guide('CARD_SPEND').reason).toContain('카드가 없어')
    expect(guide('FULL_PAYMENT').label).toBe('만기에 확정')
    expect(guide('SOMETHING_NEW').label).toBe('가입 뒤 확인')
  })
})

describe('rates of an open account', () => {
  it('shows the applied rate with the base rate', () => {
    expect(accountRate(account)).toEqual({ rate: '4.000', note: '기본 2.0%' })
    expect(accountRate({ ...account, status: 'CLOSED_EARLY' }).rate).toBe('2.000')
    expect(accountRate(openHousing).note).toBe('지금 해지하면')
  })
  it('keeps the contract rate for a server without the new fields', () => {
    const { appliedRate: _rate, preferentials: _preferentials, ...old } = account
    expect(accountRate(old)).toEqual({ rate: '2.000', note: '' })
    expect(lostFullPayment(old)).toBe(false)
  })
  it('tells a rate lost to a missed payment from one lost to an early close', () => {
    const missed: SimAccount = {
      ...account,
      missedCount: 1,
      preferentials: [{ code: 'FULL_PAYMENT', rate: '2.000', status: 'NOT_MET' }],
    }
    expect(lostFullPayment(account)).toBe(false)
    expect(lostFullPayment(missed)).toBe(true)
    expect(lostFullPayment({ ...missed, status: 'CLOSED_EARLY' })).toBe(false)
  })
})

describe('housing progress', () => {
  it('finds the next rate and the months left', () => {
    expect(nextHousingRate(policy.rates, '0.000', 1)).toEqual({
      rate: '2.300',
      text: '1개월을 넘기면',
    })
    expect(nextHousingRate(policy.rates, '2.300', 9)).toEqual({
      rate: '2.800',
      text: '12개월을 채우면 (3개월 남음)',
    })
    expect(nextHousingRate(policy.rates, '3.100', 30)).toBeNull()
  })
  it('never shows a negative remainder', () => {
    expect(remaining(12, 11, '개월')).toBe('1개월 남음')
    expect(remaining(6, 12, '회')).toBe('채움')
  })
})
