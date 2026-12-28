import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../lib/api'
import {
  emptyRank,
  emptySaving,
  emptyShared,
  type HousingPolicy,
  type RankInput,
  type RankResult,
  type SavingInput,
  type SavingResult,
  type ScoreInput,
  type ScoreResult,
} from '../../../lib/housing'
import HousingPage from '../HousingPage'
import Guide from './Guide'
import RankTab, { RankAnswer } from './RankTab'
import SavingTab, { SavingAnswer } from './SavingTab'
import { ScoreAnswer } from './ScoreTab'

const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>)
/** Visible words only, so markup changes do not break the checks. */
const text = (node: React.ReactNode) =>
  html(node)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const policy: HousingPolicy = {
  ruleVersion: 'HOUSING_SUBSCRIPTION_V1',
  checkedOn: '2026-12-28',
  deposit: {
    minMonthly: 20000,
    maxMonthly: 500000,
    nationalMonthlyCap: 250000,
    prepayMax: 24,
    depositInsured: false,
  },
  youth: {
    minMonthly: 20000,
    maxMonthly: 1000000,
    minAge: 19,
    maxAge: 34,
    serviceYearsMax: 6,
    incomeMax: 70000000,
    joinUntil: '2028-12-31',
    preferentialPrincipalCap: 50000000,
    preferentialYears: 10,
    taxFreeSalaryMax: 36000000,
    taxFreeInterestCap: 5000000,
    taxFreeYearlyPaid: 6000000,
  },
  rates: [
    { overMonths: 0, general: '0.000', youth: '0.000' },
    { overMonths: 1, general: '2.300', youth: '3.700' },
    { overMonths: 12, general: '2.800', youth: '4.200' },
    { overMonths: 24, general: '3.100', youth: '4.500' },
  ],
  regulatedAreas: [{ name: '서울 전체', since: '2025-10-16' }],
  deduction: { salaryMax: 70000000, yearlyCap: 3000000, ratePercent: 40 },
  upcoming: [{ effectiveOn: '2027-11-25', code: 'ADULT_CHILD_3_YEARS' }],
  sources: [
    {
      title: '주택공급에 관한 규칙',
      publisher: '국가법령정보센터',
      url: 'https://www.law.go.kr/법령/주택공급에관한규칙',
      effectiveOn: '2026-11-24',
    },
  ],
}

const rankInput: RankInput = {
  birthDate: '1995-03-01',
  joinedOn: '2024-12-29',
  paidCount: 24,
  balance: 2500000,
  residence: 'SEOUL_BUSAN',
  region: 'REGULATED',
  householdHead: true,
  householdHomes: 0,
  wonWithin5Years: false,
}
const rankResult: RankResult = {
  ruleVersion: 'HOUSING_SUBSCRIPTION_V1',
  asOf: '2026-12-28',
  national: {
    firstRank: false,
    availableOn: '2026-12-29',
    checks: [
      { code: 'ADULT', met: true },
      { code: 'JOIN_PERIOD', met: false, required: 24, actual: 23, metOn: '2026-12-29' },
      { code: 'PAY_COUNT', met: true, required: 24, actual: 24 },
    ],
  },
  private: {
    firstRank: false,
    availableOn: null,
    areas: [
      { area: 'UP_TO_85', required: 3000000, met: false, shortBy: 500000 },
      { area: 'UP_TO_102', required: 6000000, met: false, shortBy: 3500000 },
      { area: 'UP_TO_135', required: 10000000, met: false, shortBy: 7500000 },
      { area: 'ALL', required: 15000000, met: false, shortBy: 12500000 },
    ],
    checks: [{ code: 'DEPOSIT', met: false }],
  },
}

describe('first rank', () => {
  it('answers for both kinds of housing, with needs, own values and missing money', () => {
    const shown = text(<RankAnswer input={rankInput} result={rankResult} />)
    expect(shown).toContain('2026년 12월 29일부터 1순위예요')
    expect(shown).toContain('예치금이 모자라요')
    expect(shown).toContain('필요 24개월 · 내 값 23개월 · 2026년 12월 29일에 채워져요')
    expect(shown).toContain('필요 300만원 · 내 값 250만원')
    expect(shown).toContain('85㎡ 이하 필요 300만원 50만원 모자람')
    expect(shown).toContain('모든 면적 필요 1,500만원 1,250만원 모자람')
    expect(shown).toContain('서울·부산 기준')
  })
  const tab = (answer: Partial<React.ComponentProps<typeof RankTab>['answer']>) => (
    <RankTab
      shared={{ ...emptyShared, birthDate: '1995-03-01' }}
      onShared={() => {}}
      form={{ ...emptyRank, balance: '2500000' }}
      onForm={() => {}}
      policy={policy}
      answer={{
        pending: false,
        error: null,
        answer: null,
        submit: async () => {},
        errorOf: () => '',
        ...answer,
      }}
    />
  )
  it('separates the two addresses and lists the regulated areas', () => {
    const shown = text(tab({}))
    expect(shown).toContain('내 주민등록 주소는 어디인가요?')
    expect(shown).toContain('청약할 집은 어디에 있나요?')
    expect(shown).toContain('서울 전체 2025-10-16부터')
  })
  it('keeps the typed values and names the field when the server refuses', () => {
    const error = new ApiError('VALIDATION_ERROR', '확인', 400, undefined, {
      joinedOn: '가입일은 오늘보다 늦을 수 없습니다.',
    })
    const shown = html(tab({ error, errorOf: (path) => error.fieldErrors[path] ?? '' }))
    expect(shown).toContain('role="alert"')
    expect(shown).toContain('id="calc-joinedOn-error"')
    expect(shown).toContain('value="1995-03-01"')
    expect(shown).toContain('value="2500000"')
  })
  it('marks an answer that no longer matches the form and announces it', () => {
    const shown = html(tab({ answer: { input: rankInput, result: rankResult } }))
    expect(shown).toContain('바꾸기 전 결과')
    expect(shown).toMatch(/role="status">국민주택: 2026년 12월 29일부터/)
  })
})

describe('score', () => {
  const input: ScoreInput = {
    birthDate: '1985-01-01',
    marriedOn: '2014-05-01',
    householdOwnsHome: false,
    homelessSince: '2019-10-28',
    dependents: 2,
    joinedOn: '2016-09-28',
    spouseJoinedOn: '2023-12-28',
  }
  const result: ScoreResult = {
    ruleVersion: 'HOUSING_SUBSCRIPTION_V1',
    asOf: '2026-12-28',
    total: 46,
    max: 84,
    homeless: {
      score: 16,
      max: 32,
      from: '2019-10-28',
      months: 86,
      reason: null,
      nextOn: '2027-10-28',
      nextScore: 18,
    },
    dependents: { score: 15, max: 35, count: 2 },
    account: {
      score: 15,
      max: 17,
      own: 12,
      spouse: 3,
      countedFrom: '2016-09-28',
      months: 123,
      nextOn: '2027-09-28',
      nextScore: 16,
    },
  }
  it('shows the contract example and when each score rises (HS1)', () => {
    const shown = text(<ScoreAnswer input={input} result={result} />)
    expect(shown).toContain('46점 / 84점')
    for (const part of ['16점 / 32점', '15점 / 35점', '15점 / 17점', '7년 2개월'])
      expect(shown).toContain(part)
    expect(shown).toMatch(/2027년 9월 28일 청약통장 16점 2027년 10월 28일 무주택 기간 18점/)
    expect(shown).not.toContain('미성년일 때')
  })
  it('explains a zero for a home owner and for a single person under 30', () => {
    const zero = (reason: 'OWNS_HOME' | 'UNDER_30_SINGLE', nextOn: string | null) =>
      text(
        <ScoreAnswer
          input={{ ...input, joinedOn: '2015-01-10' }}
          result={{
            ...result,
            homeless: {
              score: 0,
              max: 32,
              from: null,
              months: null,
              reason,
              nextOn,
              nextScore: nextOn ? 2 : null,
            },
          }}
        />,
      )
    expect(zero('OWNS_HOME', null)).toContain('추첨으로 신청해요')
    const young = zero('UNDER_30_SINGLE', '2030-06-01')
    expect(young).toContain('만 30세가 되는 날부터')
    expect(young).toContain('2030년 6월 1일 무주택 기간 2점')
    expect(young).toContain('미성년일 때')
  })
})

describe('saving', () => {
  const input: SavingInput = {
    account: 'GENERAL',
    monthly: 500000,
    months: 36,
    salary: null,
    homelessHeadOrSpouse: true,
  }
  const general: SavingResult = {
    ruleVersion: 'HOUSING_SUBSCRIPTION_V1',
    account: 'GENERAL',
    rate: '3.100',
    paid: 18000000,
    interest: 860250,
    tax: 132470,
    payout: 18727780,
    nationalRecognized: 9000000,
    overCapMonthly: 250000,
    taxFreeApplied: false,
    taxFreeReason: 'GENERAL_ACCOUNT',
    deduction: { eligible: null, yearlyPaid: 6000000, base: 3000000, amount: null },
  }
  it('shows the amounts, the national cap and an unknown deduction (HV2)', () => {
    const shown = text(<SavingAnswer input={[input]} result={[general]} policy={policy} />)
    for (const amount of ['18,000,000원', '860,250원', '132,470원', '18,727,780원', '9,000,000원'])
      expect(shown).toContain(amount)
    expect(shown).toContain('월 25만원까지만 인정돼요')
    expect(shown).toContain('소득공제 금액(1년 동안 낼 때) 모름')
    expect(shown).toContain('돌려받는 세금이 아니라')
    expect(shown).toContain('전체 가입 기간으로 하나가 정해져요')
  })
  it('puts both accounts side by side and says why the interest is taxed', () => {
    const youth: SavingResult = {
      ...general,
      account: 'YOUTH',
      rate: '4.500',
      interest: 1248750,
      payout: 19000000,
      taxFreeReason: 'SALARY_OVER',
      deduction: { ...general.deduction, eligible: false, amount: 0 },
    }
    const shown = text(
      <SavingAnswer
        input={[input, { ...input, account: 'YOUTH' }]}
        result={[general, youth]}
        policy={policy}
      />,
    )
    expect(shown).toContain('항목 일반 청년')
    expect(shown).toContain('이자(세전) 860,250원 1,248,750원')
    expect(shown).toContain('총급여가 3,600만원을 넘어')
    expect(shown).toContain('대상 아님')
  })
  it('takes the monthly limits from the policy and works without it', () => {
    const tab = (policyOrNull: HousingPolicy | null, account: 'GENERAL' | 'YOUTH') =>
      text(
        <SavingTab
          form={{ ...emptySaving, account }}
          onForm={() => {}}
          policy={policyOrNull}
          answer={{
            pending: false,
            error: null,
            answer: null,
            submit: async () => {},
            errorOf: () => '',
          }}
        />,
      )
    expect(tab(policy, 'GENERAL')).toContain('2만원 ~ 50만원, 10원 단위')
    expect(tab(policy, 'YOUTH')).toContain('2만원 ~ 100만원, 10원 단위')
    expect(tab(null, 'YOUTH')).not.toContain('100만원')
  })
})

describe('guide and page', () => {
  it('states protection, changes, limits of scope and sources from the policy', () => {
    const shown = text(<Guide policy={policy} />)
    expect(shown).toContain('예금자보호 대상이 아니며')
    expect(shown).toContain('2027년 11월 25일')
    for (const word of ['특별공급', '위축지역', '재당첨 제한', '취급 은행과 청약홈'])
      expect(shown).toContain(word)
    expect(shown).toContain('확인일 2026-12-28')
    const insured = { ...policy, deposit: { ...policy.deposit, depositInsured: true } }
    expect(text(<Guide policy={insured} />)).not.toContain('예금자보호')
  })
  const page = (path: string) =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <HousingPage />
      </MemoryRouter>,
    )
  it('opens the tab named in the address and falls back to the first', () => {
    expect(page('/products/housing')).toContain('내 청약통장과 청약할 집')
    expect(page('/products/housing?tab=score')).toContain('나와 우리 세대')
    expect(page('/products/housing?tab=saving')).toContain('넣을 돈과 기간')
    expect(page('/products/housing?tab=nope')).toContain('내 청약통장과 청약할 집')
  })
  it('turns off autofill on every typed field', () => {
    for (const tab of ['rank', 'score', 'saving']) {
      const inputs = page(`/products/housing?tab=${tab}`).match(/<input[^>]*>/g) ?? []
      for (const input of inputs.filter((item) => !item.includes('type="radio"')))
        expect(input).toMatch(/autocomplete="off"/i)
    }
  })
})
