import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Preview } from '../../lib/savingsPreview'
import type { SavingsProduct, SavingsProductDetail } from '../../lib/savingsProducts'
import { SavingsProductCards } from './SavingsListPage'
import { PreviewResult, ProductDetail, ProductNotFound, SimulationLink } from './SavingsProductPage'

const render = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
/** Visible text only, so that markup between a label and its value does not matter. */
const text = (node: ReactNode) =>
  render(node)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const salary: SavingsProduct = {
  code: 'SAV_SALARY',
  category: 'SAVINGS',
  name: 'MyBank 월급 적금',
  payment: 'FIXED',
  terms: [
    { months: 12, baseRate: '3.000', maxRate: '4.100', simulationCode: null },
    { months: 24, baseRate: '3.000', maxRate: '4.100', simulationCode: null },
  ],
  preferentials: [
    { code: 'SALARY_TRANSFER', rate: '0.600' },
    { code: 'CARD_SPEND', rate: '0.300' },
    { code: 'AUTO_TRANSFER', rate: '0.200' },
  ],
  amount: { basis: 'MONTHLY', min: 10000, max: 500000, unit: 10000 },
  age: null,
}
const short: SavingsProduct = {
  ...salary,
  code: 'SAV_SHORT',
  name: 'MyBank 반년 적금',
  terms: [{ months: 6, baseRate: '2.000', maxRate: '4.000', simulationCode: null }],
  preferentials: [{ code: 'FULL_PAYMENT', rate: '2.000' }],
  age: { min: 19, max: 34 },
}
const basic: SavingsProduct = {
  ...salary,
  code: 'DEP_BASIC',
  category: 'DEPOSIT',
  name: 'MyBank 정기예금',
  payment: 'LUMP',
  terms: [
    { months: 6, baseRate: '2.800', maxRate: '2.800', simulationCode: null },
    { months: 12, baseRate: '3.000', maxRate: '3.000', simulationCode: 'TD_12' },
  ],
  preferentials: [],
  amount: { basis: 'TOTAL', min: 100000, max: 1000000000, unit: 10000 },
}
const parking: SavingsProduct = {
  ...basic,
  code: 'PARKING',
  category: 'PARKING',
  name: 'MyBank 파킹통장',
  payment: 'ANYTIME',
  terms: [{ months: null, baseRate: '2.000', maxRate: '2.000', simulationCode: 'PARKING' }],
  amount: null,
}
const detail = (item: SavingsProduct): SavingsProductDetail => ({
  catalogVersion: 'SAVINGS_CATALOG_V1',
  simulated: true,
  checkedOn: '2026-12-28',
  item,
  earlyTermination: [
    { minMonths: 0, fixedRate: '0.100', ratioOfContractRate: null },
    { minMonths: 1, fixedRate: null, ratioOfContractRate: '0.200' },
  ],
})
const page = (item: SavingsProduct, months = 0) => (
  <ProductDetail
    kind={item.category === 'SAVINGS' ? 'savings' : 'deposits'}
    detail={detail(item)}
    months={months}
  />
)

describe('product list', () => {
  const list = (months: number | null) => (
    <SavingsProductCards
      kind="savings"
      items={[short, salary]}
      months={months}
      checkedOn="2026-12-28"
    />
  )
  it('shows both rates with the conditions of the higher one, and the order used', () => {
    const shown = text(list(null))
    expect(shown).toContain('기본금리 (12개월) 연 3.0% 최고금리 (12개월) 연 4.1%')
    expect(shown).toContain('급여이체·카드 실적·자동이체 모두 채우면')
    expect(shown).toContain('빠짐없이 납입 채우면')
    expect(shown).toContain('최고금리가 높은 순서')
    expect(shown).toContain('월 1만원 ~ 50만원')
    expect(shown.indexOf('월급 적금')).toBeLessThan(shown.indexOf('반년 적금'))
  })
  it('keeps only products of the chosen term and passes the term on', () => {
    const html = render(list(24))
    expect(html).toContain('/products/savings/SAV_SALARY?months=24')
    expect(html).not.toContain('SAV_SHORT')
    expect(text(list(36))).toContain('이 기간의 상품이 없어요')
  })
})

describe('product detail', () => {
  it('opens on the term from the list and falls back to the best one', () => {
    expect(text(page(basic, 6))).toContain('기본금리 (6개월) 연 2.8%')
    expect(text(page(basic, 99))).toContain('기본금리 (12개월) 연 3.0%')
  })
  it('hands the product, term and amount over to the simulation', () => {
    expect(render(page(basic, 12))).toContain(
      'href="/simulation?product=TD_12&amp;term=12&amp;amount=10000000"',
    )
    expect(render(page(salary, 24))).toContain(
      'href="/simulation?product=SAV_SALARY&amp;term=24&amp;amount=300000"',
    )
    expect(text(page(salary, 24))).toContain('모의 운용에서 조건을 실제로 채운 만큼')
    expect(render(page(parking))).toContain('href="/simulation"')
  })
  it('leaves out an amount the product cannot take', () => {
    for (const amount of [null, 9000, 305000, 510000])
      expect(
        render(<SimulationLink product={salary} term={salary.terms[0]} amount={amount} />),
      ).toContain('href="/simulation?product=SAV_SALARY&amp;term=12"')
  })
  it('counts the youth rate from the start and does not let it be cleared', () => {
    const youth: SavingsProduct = {
      ...salary,
      code: 'SAV_YOUTH',
      preferentials: [
        { code: 'YOUTH', rate: '0.500' },
        { code: 'SALARY_TRANSFER', rate: '0.500' },
      ],
      age: { min: 19, max: 34 },
    }
    expect(text(page(youth))).toContain('적용 금리 연 3.5%')
    const boxes = render(page(youth)).match(/<input type="checkbox"[^>]*>/g)
    expect(boxes?.map((box) => /disabled=""/.test(box) && /checked=""/.test(box))).toEqual([
      true,
      false,
    ])
  })
  it('explains conditions, limits, age and early termination', () => {
    const shown = text(page(short))
    expect(shown).toContain('한 번이라도 빠지면 사라지는 금리')
    expect(shown).toContain('만 19~34세만')
    expect(shown).toContain('1개월 이상 만기 전 약정 금리의 20%')
    expect(shown).toContain('가상 상품이며 실제 예금이 아니고 예금자보호 대상이 아닙니다.')
  })
  it('has no term or maturity for the parking account', () => {
    const shown = text(page(parking))
    expect(shown).not.toContain('null')
    expect(shown).not.toContain('만기 금액')
    expect(shown).toContain('만기가 없어')
    expect(shown).toContain('제한 없음')
  })
  it('sends an unknown product back to its list', () => {
    expect(render(<ProductNotFound kind="deposits" />)).toContain('href="/products/deposits"')
  })
})

describe('preview result', () => {
  const preview: Preview = {
    ruleVersion: 'BANK_RULES_V1',
    months: 12,
    annualRate: '4.100',
    paid: 3600000,
    interest: 79950,
    tax: 12300,
    interestAfterTax: 67650,
    payout: 3667650,
  }
  const result = (product: SavingsProduct, more = {}) => (
    <PreviewResult product={product} preview={preview} pending={false} invalid={false} {...more} />
  )
  it('shows principal, interest, tax and payout together', () => {
    const shown = text(result(salary))
    expect(shown).toContain('만기에 3,667,650원')
    for (const row of [
      '원금 3,600,000원',
      '세전 이자 79,950원',
      '세금 12,300원',
      '세후 이자 67,650원',
      '받는 돈 3,667,650원',
    ])
      expect(shown).toContain(row)
  })
  it('states the assumption for flexible payments and one month for parking', () => {
    expect(text(result({ ...salary, payment: 'FLEXIBLE' }))).toContain(
      '매달 같은 금액을 넣는다고 가정했어요.',
    )
    expect(text(result(parking))).toContain('한 달 맡기면')
  })
  it('hides old figures while the amount is wrong', () => {
    const shown = text(result(salary, { preview: undefined, invalid: true }))
    expect(shown).toContain('금액을 확인하면')
    expect(shown).not.toContain('3,667,650')
  })
})
