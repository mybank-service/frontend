import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../lib/api'
import { emptyEligibility, type EligibilityResult, type MaturityResult } from '../../lib/youth'
import { youthPolicy } from '../../lib/youth.fixture'
import { CalculationError } from '../tools/parts'
import { EligibilityDetail, EligibilityHeadline } from './YouthEligibility'
import { MaturityDetail, MaturityHeadline } from './YouthMaturity'
import { YouthGuide } from './YouthPage'
import { AnswerPanel } from './youthParts'

const html = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const text = (node: React.ReactNode) =>
  html(node)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const preferred: EligibilityResult = {
  ruleVersion: 'YOUTH_SAVINGS_V1',
  ruleYear: 2026,
  eligible: true,
  type: 'PREFERRED',
  contributionPercent: 12,
  monthlyContributionMax: 60000,
  countedAge: 27,
  reasons: [],
  recruitment: 'CLOSED',
  preview2027: { type: 'PREFERRED', contributionPercent: 15, status: 'BUDGET_CONFIRMED' },
}
const rejected: EligibilityResult = {
  ...preferred,
  eligible: false,
  type: null,
  contributionPercent: null,
  monthlyContributionMax: null,
}
const answer = (result: EligibilityResult) =>
  text(
    <>
      <EligibilityHeadline result={result} />
      <EligibilityDetail result={result} form={emptyEligibility} policy={youthPolicy} />
    </>,
  )

describe('청년 상품 첫 화면', () => {
  const page = html(<YouthGuide policy={youthPolicy} />)
  it('모집 상태를 먼저 알리고 청약과 가상 적금으로 연결한다', () => {
    expect(page.indexOf('지금은 신청할 수 없어요')).toBeLessThan(page.indexOf('들 수 있나요?'))
    expect(page).toContain('2025년 12월 31일에 신규 가입이 끝났고')
    expect(page).toContain('href="/products/housing"')
    expect(page).toContain('href="/products/savings/SAV_YOUTH"')
    expect(page).toContain('정부 제도와 다른 MyBank의 가상 상품')
    expect(page).toContain('서민금융진흥원과 취급 은행에서')
  })
  it('함께 가입할 수 있는지를 응답 그대로 적는다', () => {
    const cards = page.slice(page.indexOf('함께 볼 것'), page.indexOf('모두 보기'))
    expect([...cards.matchAll(/함께 가입: <b>([^<]+)/g)].map((match) => match[1])).toEqual([
      '확인 필요',
      '가능',
      '확인 필요',
    ])
  })
  it('직장인에게 필요한 질문만 보이고 입력 칸은 자동 완성을 끈다', () => {
    expect(page).toContain('총급여')
    expect(page).not.toContain('연매출')
    expect(page).not.toContain('맞벌이 부부예요')
    expect(page).not.toContain('일하는 곳이 서울')
    for (const [input] of page.matchAll(/<input(?![^>]*type="radio")[^>]*>/g))
      expect(input).toContain('autoComplete="off"')
  })
})

describe('자격 확인 결과', () => {
  it('비율과 월 최대 금액을 먼저, 2027년 비율은 공고 전이라고 따로 적는다', () => {
    const shown = answer(preferred)
    expect(shown).toContain('들 수 있는 조건이에요 정부가 넣은 돈의 12%, 월 최대 6만원을')
    expect(shown).toContain('지금은 모집 기간이 아니라 신청할 수 없어요')
    expect(shown).toContain('기여금 15%')
    expect(shown).toContain('예산은 확정됐지만 모집 공고 전')
    expect(shown).toContain('이 비율로 받을 돈 계산하기')
  })
  it('기여금이 없는 유형은 비과세만 설명한다', () => {
    expect(
      answer({
        ...preferred,
        type: 'NO_CONTRIBUTION',
        contributionPercent: 0,
        monthlyContributionMax: 0,
      }),
    ).toContain('정부 기여금은 없지만 이자에 세금이 붙지 않아요')
  })
  it('들 수 없으면 이유를 모두 적고 만기 계산으로 넘기지 않는다', () => {
    const shown = answer({
      ...rejected,
      reasons: ['LEAP_HOLDING', 'AGE', 'PERSONAL_INCOME'],
      countedAge: 36,
      preview2027: null,
    })
    expect(shown).toContain('지금 조건으로는 들 수 없어요')
    expect(shown).toContain('먼저 해지하지 말고')
    expect(shown).toContain('만 36세예요')
    expect(shown).toContain('총급여가 7,500만원을 넘거나')
    expect(shown).not.toContain('2027년 모집에서는')
    expect(shown).not.toContain('이 비율로 받을 돈')
  })
  it('정해지지 않은 2027년 비율은 숫자를 만들지 않는다', () => {
    expect(
      answer({
        ...rejected,
        reasons: ['NO_INCOME'],
        preview2027: { type: null, contributionPercent: null, status: 'UNCONFIRMED' },
      }),
    ).toContain('2027년 모집에서는 아직 정해지지 않았어요.')
  })
})

describe('만기 금액 결과', () => {
  const result: MaturityResult = {
    ruleVersion: 'YOUTH_SAVINGS_V1',
    months: 36,
    paid: 18000000,
    interest: 1942500,
    contribution: 2160000,
    contributionInterest: 166500,
    tax: 0,
    payout: 22269000,
    effectiveRate: '18.18',
    comparison: {
      name: 'MyBank 정기적금 36개월',
      rate: '3.200',
      payout: 18751250,
      difference: 3517750,
    },
  }
  it('받는 돈을 먼저 말하고 네 몫과 비교를 나눠 보여 준다', () => {
    const shown = text(
      <>
        <MaturityHeadline result={result} />
        <MaturityDetail
          result={result}
          form={{ monthly: '500,000', rate: '7', contributionPercent: '12' }}
          policy={youthPolicy}
        />
      </>,
    )
    expect(shown).toMatch(/^ 3년 뒤 22,269,000원 을 받아요/)
    for (const part of ['18,000,000원', '1,942,500원', '2,160,000원', '166,500원', '3,517,750원'])
      expect(shown).toContain(part)
    expect(shown).toContain('연 18.18%')
    expect(shown).toContain('우대금리가 아니라 기본금리 연 5.0%')
    expect(shown).toContain('중간에 해지하면 기여금이 없고')
  })
})

describe('답 영역', () => {
  const panel = (props: Partial<Parameters<typeof AnswerPanel>[0]>) =>
    html(
      <AnswerPanel
        label="결과"
        pending={false}
        failed={false}
        stale={false}
        headline={null}
        empty="비어 있음"
        {...props}
      >
        <p>자세한 내용</p>
      </AnswerPanel>,
    )
  it('첫 줄을 낭독 영역에 두고, 입력이 바뀌면 옛 답이라고 알린다', () => {
    const shown = panel({ headline: <p>새 답</p>, stale: true })
    expect(shown).toMatch(/role="status">.*입력이 바뀌었어요.*새 답.*<\/div>/)
    expect(shown).toContain('tool-result-stale')
  })
  it('실패하면 옛 답 대신 적은 값이 남아 있다고 알린다', () => {
    expect(panel({ failed: true })).toContain('적은 값은 그대로 있어요')
    expect(panel({ failed: true })).not.toContain('자세한 내용')
  })
  it('화면에 없는 칸의 서버 오류도 보여 준다', () => {
    const error = new ApiError('VALIDATION_ERROR', '입력값을 확인해 주세요.', 400, undefined, {
      householdSize: '가구원 수를 확인해 주세요.',
    })
    const shown = html(<CalculationError error={error} fields={['birthDate']} />)
    expect(shown).toContain('role="alert"')
    expect(shown).toContain('가구원 수를 확인해 주세요.')
  })
})
