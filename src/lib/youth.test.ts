import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, resetCsrf } from './api'
import {
  calculateMaturity,
  checkEligibility,
  contributionOptions,
  emptyEligibility,
  latestOnly,
  otherFacts,
  readEligibility,
  readMaturity,
  reasonText,
  recruitmentText,
  seoulToday,
  type EligibilityForm,
} from './youth'
import { youthPolicy } from './youth.fixture'

const employee: EligibilityForm = {
  ...emptyEligibility,
  birthDate: '1998-04-10',
  serviceMonths: '18',
  salary: '34,000,000',
  smallCompany: true,
  householdIncome: '34000000',
}
const failed = (form: EligibilityForm) =>
  readEligibility(form)
    .checks.filter(([, ok]) => !ok)
    .map(([path]) => path)

afterEach(() => {
  vi.unstubAllGlobals()
  resetCsrf()
})

describe('자격 확인 요청', () => {
  it('계약 예시와 같은 본문을 만든다', () => {
    expect(readEligibility(employee).body).toEqual({
      birthDate: '1998-04-10',
      serviceMonths: 18,
      applicant: 'EMPLOYEE',
      salary: 34000000,
      totalIncome: null,
      leaveOrMilitaryPay: false,
      smallCompany: true,
      nonCapitalWorkplace: false,
      newHire: false,
      annualSales: null,
      householdSize: 1,
      householdIncome: 34000000,
      dualIncomeCouple: false,
      financialIncomeTaxed: false,
      leapAccount: 'NONE',
      hopeSavings: false,
    })
  })
  it('묻지 않은 질문의 답은 보내지 않는다', () => {
    const answered = {
      ...employee,
      nonCapitalWorkplace: true,
      newHire: true,
      annualSales: '90000000',
      dualIncomeCouple: true,
      leaveOrMilitaryPay: true,
    }
    expect(readEligibility(answered).body).toMatchObject({
      annualSales: null,
      dualIncomeCouple: false,
      leaveOrMilitaryPay: false,
      nonCapitalWorkplace: true,
    })
    expect(readEligibility({ ...answered, applicant: 'SMALL_BUSINESS' }).body).toMatchObject({
      annualSales: 90000000,
      salary: 34000000,
      smallCompany: false,
      nonCapitalWorkplace: false,
      newHire: false,
    })
    expect(
      readEligibility({ ...answered, applicant: 'NO_INCOME', householdSize: '2' }).body,
    ).toMatchObject({
      salary: null,
      totalIncome: null,
      annualSales: null,
      leaveOrMilitaryPay: true,
      smallCompany: true,
      nonCapitalWorkplace: false,
      dualIncomeCouple: true,
    })
  })
  it('빠졌거나 읽을 수 없는 칸을 알려 준다', () => {
    expect(failed(emptyEligibility)).toEqual(['birthDate', 'salary', 'householdIncome'])
    expect(readEligibility(emptyEligibility).body).toBeNull()
    expect(failed({ ...employee, salary: '', totalIncome: '2천만' })).toEqual(['totalIncome'])
    expect(failed({ ...employee, applicant: 'SMALL_BUSINESS' })).toEqual(['annualSales'])
    expect(failed({ ...employee, applicant: 'NO_INCOME', salary: '모름' })).toEqual([])
  })
  it('CSRF 토큰과 함께 계산 주소로 보낸다', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ token: 't', headerName: 'X-XSRF-TOKEN' }))
      .mockImplementation(async () => Response.json({ ok: true }))
    vi.stubGlobal('fetch', send)
    await checkEligibility(readEligibility(employee).body!)
    await calculateMaturity({ monthly: 500000, rate: '7.0', contributionPercent: 12 })
    expect(send.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/auth/csrf',
      '/api/v1/calculators/youth-eligibility',
      '/api/v1/calculators/youth-maturity',
    ])
    expect(send.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      headers: { 'X-XSRF-TOKEN': 't' },
    })
    expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({
      monthly: 500000,
      rate: '7.0',
      contributionPercent: 12,
    })
  })
})

describe('만기 금액 요청', () => {
  it('적은 값을 숫자와 십진 문자열로 바꾼다', () => {
    expect(readMaturity({ monthly: '333,000', rate: '7', contributionPercent: '6' }).body).toEqual({
      monthly: 333000,
      rate: '7',
      contributionPercent: 6,
    })
    expect(readMaturity({ monthly: '', rate: '7', contributionPercent: '6' }).body).toBeNull()
  })
})

describe('늦게 온 답', () => {
  it('새 요청을 보낸 뒤에 온 이전 답과 오류는 버린다', async () => {
    const requests = latestOnly()
    let slow!: (value: string) => void
    let broken!: (cause: unknown) => void
    const first = requests.run(() => new Promise<string>((resolve) => (slow = resolve)))
    const second = requests.run(() => new Promise<string>((_, reject) => (broken = reject)))
    const third = requests.run(async () => '새 답')
    expect(await third).toEqual({ value: '새 답' })
    slow('옛 답')
    broken(new Error('옛 오류'))
    expect(await first).toBeNull()
    expect(await second).toBeNull()
  })
  it('마지막 요청의 오류는 돌려주고, 화면을 떠나면 버린다', async () => {
    const requests = latestOnly()
    const error = new ApiError('VALIDATION_ERROR', '입력값을 확인해 주세요.', 400)
    expect(await requests.run(() => Promise.reject(error))).toEqual({ error })
    const left = requests.run(async () => '답')
    requests.cancel()
    expect(await left).toBeNull()
  })
})

describe('제도 안내 문장', () => {
  const { recruitment } = youthPolicy.future
  it('모집 기간이 아니면 신청할 수 없다고 하고 다음 모집을 알린다', () => {
    expect(recruitmentText(recruitment, '2026-12-28')).toEqual({
      title: '지금은 신청할 수 없어요',
      detail:
        '모집 기간이 아니에요. 다음 모집은 2027년 1분기 예정이고, 날짜는 아직 나오지 않았어요.',
    })
    expect(recruitmentText({ status: 'CLOSED', rounds: [] }, '2026-12-28').detail).toContain(
      '아직 발표되지 않았어요',
    )
  })
  it('모집 중이면 끝나는 날을 알린다', () => {
    expect(recruitmentText({ ...recruitment, status: 'OPEN' }, '2026-10-16')).toEqual({
      title: '지금 신청할 수 있어요',
      detail: '2차 모집은 2026년 10월 16일까지예요.',
    })
  })
  it('오늘은 서울 날짜다', () => {
    expect(seoulToday(new Date('2026-12-27T15:30:00Z'))).toBe('2026-12-28')
  })
  it('비율 목록에서 다음 해에만 있는 비율을 예정으로 표시한다', () => {
    expect(contributionOptions(youthPolicy.future.contribution)).toEqual([
      { percent: 0, label: '0% · 기여금 없음', planned: false },
      { percent: 6, label: '6% · 일반형', planned: false },
      { percent: 12, label: '12% · 우대형', planned: false },
      { percent: 15, label: '15% · 우대형 (2027년 예정)', planned: true },
      { percent: 25, label: '25% · 비수도권 중소기업 (2027년 예정)', planned: true },
    ])
  })
  it('가구 소득 이유에 그 가구의 기준 금액을 적는다', () => {
    const text = (householdSize: number, dualIncomeCouple: boolean) =>
      reasonText('HOUSEHOLD_INCOME', youthPolicy, { householdSize, dualIncomeCouple }, 27)
    expect(text(1, false)).toContain('200%를 넘어요. 1인 가구는 연 6,154만 1,712원까지예요.')
    expect(text(2, true)).toContain('250%를 넘어요. 2인 가구는 연 1억 2,597만 8,760원까지예요.')
  })
  it('함께 볼 상품의 핵심 숫자를 응답 값으로 쓴다', () => {
    expect(youthPolicy.others.map(otherFacts)).toEqual([
      ['24개월 이상 유지하면 연 4.5% (세전)', '월 최대 100만원', '2028년 12월 31일까지 가입'],
      [
        '15개월 이상 넣으면 기본 연 5.0% (세전)',
        '월 최대 55만원, 최대 24개월',
        '넣은 돈의 100%를 정부가 더해 줘요',
        '2029년 12월 31일까지 가입',
      ],
      ['최고 연 5.0% (세전)', '월 최대 50만원, 최대 36개월', '정부가 월 30만원을 더해 줘요'],
    ])
  })
})
