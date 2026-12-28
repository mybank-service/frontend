import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { AccountDetail, SimAccount } from '../lib/simulation'
import type { HousingTerms } from '../lib/simulationProducts'
import { housingProduct } from '../lib/simulationProducts'
import { AccountView, CloseNotice } from './SimulationAccountPage'
import { JoinTerms, OpenedAccount, ProductButtons } from './SimulationOpenPanel'
import { AccountConditions } from './SimulationPage'

const text = (node: ReactNode) =>
  renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const terms: HousingTerms = {
  checkedOn: '2026-12-28',
  deposit: { minMonthly: 20000, maxMonthly: 500000, nationalMonthlyCap: 250000 },
  rates: [
    { overMonths: 0, general: '0.000' },
    { overMonths: 1, general: '2.300' },
    { overMonths: 12, general: '2.800' },
    { overMonths: 24, general: '3.100' },
  ],
}
const short: SimAccount = {
  id: 'a1',
  kind: 'INSTALLMENT_SAVINGS',
  productCode: 'SAV_SHORT',
  name: 'MyBank 반년 적금 6개월',
  annualRate: '2.000',
  appliedRate: '2.000',
  preferentials: [{ code: 'FULL_PAYMENT', rate: '2.000', status: 'NOT_MET' }],
  termMonths: 6,
  openedOn: '2026-01-05',
  maturityDate: '2026-07-05',
  monthlyAmount: 300000,
  paidCount: 2,
  missedCount: 1,
  balance: 600000,
  status: 'ACTIVE',
  closedOn: null,
}
/** SH2 of the contract: 11 months in, 12 payments of 250,000 won. */
const housing: SimAccount = {
  ...short,
  kind: 'HOUSING_SUBSCRIPTION',
  productCode: 'HOUSING',
  name: 'MyBank 청약통장',
  annualRate: '0.000',
  appliedRate: '2.300',
  preferentials: [],
  termMonths: null,
  maturityDate: null,
  monthlyAmount: 250000,
  paidCount: 12,
  missedCount: 0,
  balance: 3000000,
}
const housingDetail: AccountDetail = {
  account: housing,
  transactions: [],
  installments: [],
  quote: {
    maturity: null,
    earlyClose: {
      elapsedMonths: 11,
      elapsedDays: 334,
      appliedRate: '2.300',
      interest: 31625,
      tax: 4860,
      payout: 3026765,
    },
  },
  housing: {
    elapsedMonths: 11,
    nationalRecognized: 3000000,
    ranks: [
      { region: 'REGULATED', months: 24, payments: 24, met: false },
      { region: 'NON_CAPITAL', months: 6, payments: 6, met: true },
    ],
  },
}
const view = (detail: AccountDetail) =>
  text(<AccountView detail={detail} housingTerms={terms} onClose={() => undefined} />)

describe('housing account', () => {
  it('shows the money, the next rate and what is left until the first rank', () => {
    const shown = view(housingDetail)
    expect(shown).toContain('지금까지 낸 돈 ₩3,000,000')
    expect(shown).toContain('지금 해지하면 받는 돈 ₩3,026,765')
    expect(shown).toContain('연 2.8% 12개월을 채우면 (1개월 남음)')
    expect(shown).toContain('규제지역 13개월 남음 / 24개월 12회 남음 / 24회 모으는 중')
    expect(shown).toContain('채움 / 6개월 채움 / 6회 채웠어요')
    expect(shown).toContain('만기 없음')
    expect(shown).not.toContain('중도해지')
    expect(shown).not.toContain('null')
  })
  it('hides the progress after it is closed', () => {
    const shown = view({
      ...housingDetail,
      account: { ...housing, status: 'CLOSED', balance: 0, closedOn: '2026-12-05' },
      quote: null,
    })
    expect(shown).not.toContain('지금까지 낸 돈')
    expect(shown).toContain('해지한 날 기준')
  })
  it('cannot be opened twice', () => {
    const shown = text(
      <ProductButtons
        products={[housingProduct(terms)]}
        housing={housing}
        busy={false}
        onChoose={() => undefined}
      />,
    )
    expect(shown).toContain('이미 가지고 있어요')
  })
})

describe('account with preferential rates', () => {
  it('says clearly that a missed payment took the rate away', () => {
    expect(text(<AccountConditions account={short} />)).toContain(
      '미납이 있어 빠짐없이 납입 우대 2.0%p가 사라졌어요',
    )
    expect(view({ account: short, transactions: [], installments: null, quote: null })).toContain(
      '빠짐없이 납입 +2.0%p 미충족',
    )
  })
  it('uses the applied rate for the maturity estimate', () => {
    const shown = view({
      account: { ...short, annualRate: '3.000', appliedRate: '3.800', missedCount: 0 },
      transactions: [],
      installments: null,
      quote: { maturity: { interest: 74100, tax: 11400, payout: 3662700 }, earlyClose: null },
    })
    expect(shown).toContain('적용 금리 연 3.8%')
    expect(shown).toContain('₩3,662,700')
  })
  it('renders an account from a server without the new fields', () => {
    const { appliedRate: _rate, preferentials: _preferentials, ...old } = short
    const shown = view({ account: old, transactions: [], installments: null, quote: null })
    expect(shown).toContain('연 2.0% · 가정값')
    expect(shown).not.toContain('우대 조건')
  })
  it('warns before closing about what is lost', () => {
    expect(text(<CloseNotice account={short} />)).toContain('우대금리를 받지 못해요')
    expect(text(<CloseNotice account={housing} />)).toContain(
      '가입 기간과 납입 횟수를 처음부터 세요',
    )
    expect(text(<CloseNotice account={{ ...short, preferentials: [] }} />)).not.toContain(
      '우대금리',
    )
  })
})

describe('joining', () => {
  it('shows both rates and why each condition is met or not', () => {
    const term = { months: 12, baseRate: '3.000', maxRate: '4.100', simulationCode: null }
    const shown = text(
      <JoinTerms
        product={{
          code: 'SAV_SALARY',
          category: 'SAVINGS',
          name: 'MyBank 월급 적금',
          payment: 'FIXED',
          terms: [term],
          preferentials: [
            { code: 'SALARY_TRANSFER', rate: '0.600' },
            { code: 'CARD_SPEND', rate: '0.300' },
          ],
          amount: null,
          age: null,
        }}
        term={term}
        sandbox={{ monthlyIncome: 3000000, accounts: [] }}
        housing={null}
        onTerm={() => undefined}
      />,
    )
    expect(shown).toContain('기본 연 3.0% 최고 연 4.1%')
    expect(shown).toContain('급여이체 +0.6%p 받아요 월 급여가 50만 원 이상이라')
    expect(shown).toContain('카드 실적 +0.3%p 못 받아요')
  })
  it('shows the conditions of the reply afterwards', () => {
    expect(text(<OpenedAccount account={short} />)).toContain('빠짐없이 납입 +2.0%p 미충족')
  })
})
