import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { startForm, type MatchResult } from '../../lib/savingsMatch'
import type { SavingsProduct, SavingsProductList } from '../../lib/savingsProducts'
import SavePage, { MatchAnswer, answerText } from './SavePage'

/** 계약 4장의 예시(SM1). 상품 세부 이자는 4.1의 확인용 값이다. */
const result: MatchResult = {
  ruleVersion: 'SAVINGS_MATCH_V1',
  surplus: 900000,
  suggestedMonthly: 630000,
  monthly: 630000,
  months: 12,
  notice: null,
  emergency: { target: 5700000, current: 3000000, shortBy: 2700000 },
  products: [
    {
      code: 'SAV_BASIC',
      rate: '3.500',
      monthly: 630000,
      restMonthly: 0,
      netInterest: 121265,
      restNetInterest: 0,
      totalNetInterest: 121265,
      metConditions: [],
      missedConditions: [],
    },
    {
      code: 'SAV_SALARY',
      rate: '3.800',
      monthly: 500000,
      restMonthly: 130000,
      netInterest: 104490,
      restNetInterest: 14310,
      totalNetInterest: 118800,
      metConditions: ['SALARY_TRANSFER', 'AUTO_TRANSFER'],
      missedConditions: [{ code: 'CARD_SPEND', rate: '0.300', extraNetInterest: 8250 }],
    },
  ],
  excluded: [{ code: 'SAV_SHORT', reason: 'TERM' }],
  combination: {
    lines: [
      { code: 'SAV_YOUTH', monthly: 300000, rate: '4.000', netInterest: 65990 },
      { code: 'SAV_SALARY', monthly: 330000, rate: '3.800', netInterest: 68960 },
    ],
    totalNetInterest: 134950,
  },
  baseline: { code: 'PARKING', rate: '2.000', netInterest: 69300, difference: 65650 },
}
const item = (code: string, name: string, category = 'SAVINGS') =>
  ({ code, name, category }) as SavingsProduct
const catalog: SavingsProductList = {
  catalogVersion: 'SAVINGS_CATALOG_V1',
  simulated: true,
  checkedOn: '2026-12-28',
  earlyTermination: [],
  items: [
    item('SAV_BASIC', 'MyBank 정기적금'),
    item('SAV_SALARY', 'MyBank 월급 적금'),
    item('SAV_YOUTH', 'MyBank 청년 첫 적금'),
    item('SAV_SHORT', 'MyBank 반년 적금'),
    item('PARKING', 'MyBank 파킹통장', 'PARKING'),
  ],
}
const html = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const text = (change: Partial<MatchResult> = {}) =>
  html(<MatchAnswer result={{ ...result, ...change }} catalog={catalog} />).replace(/<[^>]+>/g, '')
const empty: Partial<MatchResult> = {
  products: [],
  combination: { lines: [], totalNetInterest: 0 },
}

describe('저축 추천 결과', () => {
  it('저축액과 이자를 한 문장으로 먼저 말하고 비상금은 그보다 위에 알린다', () => {
    const line = '매달 63만원씩 모으면 1년 뒤 이자로 134,950원(세후)을 받아요'
    expect(answerText(result)).toBe(line + '.')
    const shown = text()
    expect(shown).toContain(line)
    expect(shown).toContain('석 달 지출 570만원(가정값)보다 270만원 모자라요')
    expect(shown.indexOf('비상금을 먼저')).toBeLessThan(shown.indexOf(line))
  })
  it('나눠 넣기, 파킹통장과의 차이, 순위, 못 채운 조건, 빠진 이유를 보여 준다', () => {
    const shown = text()
    expect(shown).toContain('MyBank 청년 첫 적금매달 30만원 · 연 4.0%65,990원')
    expect(shown).toContain('나눠 넣으면 65,650원 더 받아요')
    expect(shown).toContain('세후 이자가 큰 순서')
    expect(shown).toContain('한도를 넘는 13만원은 파킹통장에 넣어 14,310원')
    expect(shown).toContain('카드 실적을 채우면 이자가 8,250원 늘어요')
    expect(shown).toContain('MyBank 반년 적금 1년 동안 모으는 상품이 아니에요')
  })
  it('상품 이름을 상세 화면으로 연결하고 파킹통장은 예금에서 찾는다', () => {
    const lines = [{ code: 'PARKING', monthly: 10000, rate: '2.000', netInterest: 1 }]
    const shown = html(
      <MatchAnswer
        result={{ ...result, combination: { lines, totalNetInterest: 1 } }}
        catalog={catalog}
      />,
    )
    expect(shown).toContain('href="/products/savings/SAV_BASIC"')
    expect(shown).toContain('href="/products/deposits/PARKING"')
  })
  it.each([
    ['NO_SURPLUS', '남는 돈이 없어'],
    ['TOO_SMALL', '남는 돈이 적어'],
  ] as const)('%s이면 적금 대신 소비 분석으로 잇는다', (notice, message) => {
    const shown = html(<MatchAnswer result={{ ...result, ...empty, notice }} catalog={catalog} />)
    expect(shown).toContain(message)
    expect(shown).toContain('href="/spending"')
    expect(shown).not.toContain('/products/savings/')
  })
  it('남는 돈보다 많이 넣으면 알리고 계산은 보여 준다', () => {
    const shown = text({ notice: 'OVER_SURPLUS' })
    expect(shown).toContain('남는 돈보다 많이 넣어요')
    expect(shown).toContain('134,950원')
    expect(text({ notice: 'OVER_SURPLUS', surplus: -100000 })).toContain('남는 돈이 없어요')
  })
  it('비상금을 모르거나 충분하면 알리지 않는다', () => {
    for (const shortBy of [null, 0])
      expect(text({ emergency: { target: 5700000, current: null, shortBy } })).not.toContain(
        '비상금',
      )
  })
  it('상품 이름을 못 받아도 결과를 보여 주고 다시 불러오게 한다', () => {
    const shown = html(<MatchAnswer result={result} catalog={null} onRetryNames={() => {}} />)
    expect(shown).toContain('SAV_BASIC')
    expect(shown).toContain('다시 불러오기')
    expect(shown).toContain('134,950원')
  })
})

describe('저축 추천 화면', () => {
  const flow = { month: '2026-11', income: 2800000, spend: 1900000, cash: null, sample: false }
  it('넘어온 값이 없으면 빈 입력으로 시작한다', () => {
    const shown = html(<SavePage memory={{}} />)
    expect(shown).toContain('월 수입과 월 지출을 넣으면')
    expect(shown).toContain('href="/products/youth"')
    expect(shown).toContain('href="/products/housing"')
    expect(shown.indexOf('save-answer')).toBeGreaterThan(shown.indexOf('tool-form'))
  })
  it('넘어온 값이 있으면 채우고 출처를 밝히며 결과를 앞에 둔다', () => {
    const shown = html(<SavePage flow={flow} memory={{}} />)
    expect(shown).toContain('value="2,800,000"')
    expect(shown).toContain('11월 은행 내역 기준')
    expect(shown).not.toContain('샘플')
    expect(shown.indexOf('save-answer')).toBeLessThan(shown.indexOf('tool-form'))
    expect(html(<SavePage flow={{ ...flow, sample: true }} memory={{}} />)).toContain('샘플')
  })
  it('돌아오면 고친 값과 결과를 보여 주고, 은행 값이 달라졌으면 새로 시작한다', () => {
    const form = { ...startForm(flow), monthlyIncome: '3,100,000', months: '24' as const }
    const memory = { current: { flow: '2026-11|2800000|1900000||false', form, result } }
    const shown = html(<SavePage flow={flow} memory={memory} />)
    expect(shown).toContain('value="3,100,000"')
    expect(shown).toContain('직접 고친 값으로 계산했어요')
    expect(shown).toContain('134,950원')
    const fresh = html(<SavePage flow={{ ...flow, spend: 1800000 }} memory={memory} />)
    expect(fresh).toContain('value="2,800,000"')
    expect(fresh).not.toContain('134,950원')
  })
})
