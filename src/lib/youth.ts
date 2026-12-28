import { request } from './api'
import { koreanWon, rate } from './format'
import { normalizeRate, parseWholeNumber, type Source } from './learning'

/** 계약: docs/api/bank-products.md 2장 (YOUTH_SAVINGS_V1) */
export type ApplicantType = 'EMPLOYEE' | 'SMALL_BUSINESS' | 'NO_INCOME'
export type LeapAccount = 'NONE' | 'HOLDING' | 'MATURED'
export type ContributionType = 'NO_CONTRIBUTION' | 'GENERAL' | 'PREFERRED' | 'PREFERRED_NON_CAPITAL'
type RuleStatus = 'CONFIRMED' | 'BUDGET_CONFIRMED' | 'PLANNED' | 'UNCONFIRMED'

export interface Recruitment {
  status: 'OPEN' | 'CLOSED'
  /** 날짜가 정해지지 않은 회차는 applyFrom이 null이고 expected("2027-Q1")만 있다. */
  rounds: {
    round: number
    applyFrom: string | null
    applyTo: string | null
    expected: string | null
  }[]
}
export interface MedianIncomeRow {
  householdSize: number
  percent150: number
  percent200: number
  percent250: number
}
export interface OtherProduct {
  code: string
  name: string
  status: 'OPEN' | 'CLOSED'
  joinUntil: string | null
  monthlyMax: number | null
  months: number | null
  rate: string | null
  rateBasis: string | null
  matchPercent: number | null
  governmentMonthly: number | null
}
export interface Combination {
  first: { code: string; name: string }
  second: { code: string; name: string }
  result: 'YES' | 'NO' | 'UNCONFIRMED'
}
export interface YouthPolicy {
  ruleVersion: string
  checkedOn: string
  future: {
    code: string
    name: string
    months: number
    monthlyMin: number
    monthlyMax: number
    monthlyUnit: number
    baseRate: string
    maxRates: string[]
    taxFreeJoinUntil: string
    preferentials: {
      code: string
      rate: string
      salaryMax: number | null
      totalIncomeMax: number | null
    }[]
    eligibility: {
      year: number
      minAge: number
      maxAge: number
      serviceMonthsMax: number
      salaryMax: number
      totalIncomeMax: number
      householdPercentMax: number
      householdPercentMaxDualIncome: number
    }
    recruitment: Recruitment
    contribution: {
      year: number
      status: RuleStatus
      requirementStatus: RuleStatus
      rates: { type: ContributionType; percent: number }[]
    }[]
    medianIncome: { year: number; rows: MedianIncomeRow[] }
  }
  leap: {
    code: string
    name: string
    status: string
    joinEndedOn: string
    months: number
    monthlyMax: number
    keepMonths: number
    keepTaxFree: boolean
    keepContributionPercent: number
  }
  others: OtherProduct[]
  combinations: Combination[]
  sources: Source[]
}

export interface EligibilityInput {
  birthDate: string
  serviceMonths: number
  applicant: ApplicantType
  salary: number | null
  totalIncome: number | null
  leaveOrMilitaryPay: boolean
  smallCompany: boolean
  nonCapitalWorkplace: boolean
  newHire: boolean
  annualSales: number | null
  householdSize: number
  householdIncome: number
  dualIncomeCouple: boolean
  financialIncomeTaxed: boolean
  leapAccount: LeapAccount
  hopeSavings: boolean
}
export interface EligibilityResult {
  ruleVersion: string
  ruleYear: number
  eligible: boolean
  type: ContributionType | null
  contributionPercent: number | null
  monthlyContributionMax: number | null
  countedAge: number
  reasons: string[]
  recruitment: 'OPEN' | 'CLOSED'
  preview2027: {
    type: ContributionType | null
    contributionPercent: number | null
    status: RuleStatus
  } | null
}
export interface MaturityInput {
  monthly: number
  rate: string
  contributionPercent: number
}
export interface MaturityResult {
  ruleVersion: string
  months: number
  paid: number
  interest: number
  contribution: number
  contributionInterest: number
  tax: number
  payout: number
  effectiveRate: string
  comparison: { name: string; rate: string; payout: number; difference: number }
}

export const fetchYouthPolicy = (signal?: AbortSignal) =>
  request<YouthPolicy>('/policy-products/youth-savings', { signal })
export const checkEligibility = (body: EligibilityInput, signal?: AbortSignal) =>
  request<EligibilityResult>('/calculators/youth-eligibility', { method: 'POST', body, signal })
export const calculateMaturity = (body: MaturityInput, signal?: AbortSignal) =>
  request<MaturityResult>('/calculators/youth-maturity', { method: 'POST', body, signal })

/** 화면에 적은 그대로의 값. 화면 메모리에만 둔다. */
export interface EligibilityForm {
  birthDate: string
  serviceMonths: string
  applicant: ApplicantType
  salary: string
  totalIncome: string
  leaveOrMilitaryPay: boolean
  smallCompany: boolean
  nonCapitalWorkplace: boolean
  newHire: boolean
  annualSales: string
  householdSize: string
  householdIncome: string
  dualIncomeCouple: boolean
  financialIncomeTaxed: boolean
  leapAccount: LeapAccount
  hopeSavings: boolean
}
export const emptyEligibility: EligibilityForm = {
  birthDate: '',
  serviceMonths: '0',
  applicant: 'EMPLOYEE',
  salary: '',
  totalIncome: '',
  leaveOrMilitaryPay: false,
  smallCompany: false,
  nonCapitalWorkplace: false,
  newHire: false,
  annualSales: '',
  householdSize: '1',
  householdIncome: '',
  dualIncomeCouple: false,
  financialIncomeTaxed: false,
  leapAccount: 'NONE',
  hopeSavings: false,
}

/** 신청자 구분에 따라 묻는 질문. 묻지 않은 질문의 답은 보내지 않는다. */
export function questions(form: EligibilityForm) {
  const employee = form.applicant === 'EMPLOYEE'
  const noIncome = form.applicant === 'NO_INCOME'
  const company = employee || (noIncome && form.leaveOrMilitaryPay)
  return {
    income: !noIncome,
    annualSales: form.applicant === 'SMALL_BUSINESS',
    leaveOrMilitaryPay: noIncome,
    smallCompany: company,
    newHire: company && form.smallCompany,
    nonCapitalWorkplace: employee && form.smallCompany,
    dualIncomeCouple: form.householdSize === '2',
  }
}

type Check = [path: string, ok: boolean, message: string]
const wonMessage = '원 단위 숫자로 적어 주세요. 쉼표는 넣어도 돼요.'

/** 적은 값을 요청 본문으로 바꾼다. 읽을 수 없는 칸이 있으면 본문은 null이다. */
export function readEligibility(form: EligibilityForm): {
  body: EligibilityInput | null
  checks: Check[]
} {
  const ask = questions(form)
  const amount = (shown: boolean, text: string) =>
    shown && text.trim() ? parseWholeNumber(text) : null
  const unread = (shown: boolean, text: string, value: number | null) =>
    shown && !!text.trim() && value === null
  const serviceMonths = parseWholeNumber(form.serviceMonths.trim() || '0')
  const salary = amount(ask.income, form.salary)
  const totalIncome = amount(ask.income, form.totalIncome)
  const annualSales = amount(ask.annualSales, form.annualSales)
  const householdIncome = parseWholeNumber(form.householdIncome)
  const noAmount = ask.income && !form.salary.trim() && !form.totalIncome.trim()
  const checks: Check[] = [
    ['birthDate', /^\d{4}-\d{2}-\d{2}$/.test(form.birthDate), '생년월일을 골라 주세요.'],
    ['serviceMonths', serviceMonths !== null, '개월 수를 숫자로 적어 주세요.'],
    [
      'salary',
      !noAmount && !unread(ask.income, form.salary, salary),
      noAmount ? '총급여와 종합소득금액 중 하나는 적어 주세요.' : wonMessage,
    ],
    ['totalIncome', !unread(ask.income, form.totalIncome, totalIncome), wonMessage],
    ['annualSales', !ask.annualSales || annualSales !== null, wonMessage],
    ['householdIncome', householdIncome !== null, wonMessage],
  ]
  if (serviceMonths === null || householdIncome === null || checks.some(([, ok]) => !ok))
    return { body: null, checks }
  return {
    checks,
    body: {
      birthDate: form.birthDate,
      serviceMonths,
      applicant: form.applicant,
      salary,
      totalIncome,
      leaveOrMilitaryPay: ask.leaveOrMilitaryPay && form.leaveOrMilitaryPay,
      smallCompany: ask.smallCompany && form.smallCompany,
      nonCapitalWorkplace: ask.nonCapitalWorkplace && form.nonCapitalWorkplace,
      newHire: ask.newHire && form.newHire,
      annualSales,
      householdSize: Number(form.householdSize),
      householdIncome,
      dualIncomeCouple: ask.dualIncomeCouple && form.dualIncomeCouple,
      financialIncomeTaxed: form.financialIncomeTaxed,
      leapAccount: form.leapAccount,
      hopeSavings: form.hopeSavings,
    },
  }
}

export interface MaturityForm {
  monthly: string
  rate: string
  contributionPercent: string
}
export function readMaturity(form: MaturityForm): { body: MaturityInput | null; checks: Check[] } {
  const monthly = parseWholeNumber(form.monthly)
  const percent = normalizeRate(form.rate)
  return {
    checks: [
      ['monthly', monthly !== null, wonMessage],
      ['rate', percent !== null, '연 % 숫자로 적어 주세요. 소수 셋째 자리까지 쓸 수 있어요.'],
    ],
    body:
      monthly === null || percent === null
        ? null
        : { monthly, rate: percent, contributionPercent: Number(form.contributionPercent) },
  }
}

/** 가장 나중에 보낸 요청의 답만 돌려준다. 새 요청이나 cancel 뒤에 온 이전 답은 null이다. */
export function latestOnly() {
  let current: AbortController | null = null
  return {
    cancel: () => current?.abort(),
    async run<T>(
      send: (signal: AbortSignal) => Promise<T>,
    ): Promise<{ value: T } | { error: unknown } | null> {
      current?.abort()
      const mine = (current = new AbortController())
      try {
        const value = await send(mine.signal)
        return mine.signal.aborted ? null : { value }
      } catch (error) {
        return mine.signal.aborted ? null : { error }
      }
    },
  }
}

export const koreanDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}년 ${month}월 ${day}일`
}
export const seoulToday = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)

/** 지금 신청할 수 있는지는 서버의 status를 따르고, 날짜는 안내에만 쓴다. */
export function recruitmentText({ status, rounds }: Recruitment, today: string) {
  if (status === 'OPEN') {
    const now = rounds.find((r) => r.applyFrom && r.applyFrom <= today && r.applyTo! >= today)
    return {
      title: '지금 신청할 수 있어요',
      detail: now ? `${now.round}차 모집은 ${koreanDate(now.applyTo!)}까지예요.` : '',
    }
  }
  const next = rounds.find((r) => !r.applyFrom || r.applyFrom > today)
  const quarter = /^(\d{4})-Q([1-4])$/.exec(next?.expected ?? '')
  const when = next?.applyFrom
    ? `${koreanDate(next.applyFrom)}부터예요.`
    : quarter
      ? `${quarter[1]}년 ${quarter[2]}분기 예정이고, 날짜는 아직 나오지 않았어요.`
      : '아직 발표되지 않았어요.'
  return {
    title: '지금은 신청할 수 없어요',
    detail: `모집 기간이 아니에요. 다음 모집은 ${when}`,
  }
}

export const typeLabels: Record<ContributionType, string> = {
  NO_CONTRIBUTION: '기여금 없음',
  GENERAL: '일반형',
  PREFERRED: '우대형',
  PREFERRED_NON_CAPITAL: '비수도권 중소기업',
}

/** 고를 수 있는 기여금 비율. 다음 해에만 있는 비율은 예정이라고 적는다. */
export function contributionOptions(years: YouthPolicy['future']['contribution']) {
  const options = new Map<number, { label: string; planned: boolean }>()
  for (const { year, status, rates } of years)
    for (const { type, percent } of rates) {
      const planned = status !== 'CONFIRMED'
      if (!options.has(percent))
        options.set(percent, {
          label: `${percent}% · ${typeLabels[type]}${planned ? ` (${year}년 예정)` : ''}`,
          planned,
        })
    }
  return [...options].map(([percent, option]) => ({ percent, ...option }))
}

/** 들 수 없는 이유. 한도 금액은 제도 정보에서 가져온다. */
export function reasonText(
  code: string,
  { future }: YouthPolicy,
  input: Pick<EligibilityInput, 'householdSize' | 'dualIncomeCouple'>,
  countedAge: number,
): string {
  const rule = future.eligibility
  switch (code) {
    case 'FINANCIAL_INCOME':
      return '최근 3년 안에 금융소득종합과세 대상이었어요.'
    case 'LEAP_HOLDING':
      return '청년도약계좌를 가지고 있어요. 먼저 해지하지 말고 정해진 순서로 갈아타야 해요.'
    case 'LEAP_MATURED':
      return '청년도약계좌를 만기까지 채운 사람은 들 수 없어요.'
    case 'HOPE_HOLDING':
      return '청년희망적금을 가지고 있어요.'
    case 'AGE':
      return `만 ${rule.minAge}세 이상이고, 군 복무 기간을 뺀 나이가 만 ${rule.maxAge}세 이하여야 해요. 복무 기간을 뺀 나이는 만 ${countedAge}세예요.`
    case 'NO_INCOME':
      return '소득이 없어요. 육아휴직급여나 군 장병 급여를 받았다면 "소득 없음"을 고르고 표시해 주세요.'
    case 'PERSONAL_INCOME':
      return `총급여가 ${koreanWon(rule.salaryMax)}을 넘거나 종합소득금액이 ${koreanWon(rule.totalIncomeMax)}을 넘어요.`
    case 'HOUSEHOLD_INCOME': {
      const percent = input.dualIncomeCouple
        ? rule.householdPercentMaxDualIncome
        : rule.householdPercentMax
      const row = future.medianIncome.rows.find((r) => r.householdSize === input.householdSize)
      const limit = row?.[`percent${percent}` as keyof MedianIncomeRow]
      return `가구 소득이 기준중위소득 ${percent}%를 넘어요.${limit ? ` ${input.householdSize}인 가구는 연 ${koreanWon(limit)}까지예요.` : ''}`
    }
    default:
      return `그 밖의 가입 조건에 맞지 않아요. (${code})`
  }
}

export const combinationLabels: Record<Combination['result'], string> = {
  YES: '가능',
  NO: '불가',
  UNCONFIRMED: '확인 필요',
}

/** 함께 볼 상품의 핵심 숫자 */
export function otherFacts(product: OtherProduct): string[] {
  const { rateBasis } = product
  const held = /^HELD_(\d+)_MONTHS$/.exec(rateBasis ?? '')
  const from = /^BASE_FROM_(\d+)_MONTHS$/.exec(rateBasis ?? '')
  const basis = held
    ? `${held[1]}개월 이상 유지하면 `
    : from
      ? `${from[1]}개월 이상 넣으면 기본 `
      : rateBasis === 'MAX'
        ? '최고 '
        : ''
  return [
    product.rate && `${basis}연 ${rate(product.rate)}% (세전)`,
    product.monthlyMax !== null &&
      `월 최대 ${koreanWon(product.monthlyMax)}${product.months ? `, 최대 ${product.months}개월` : ''}`,
    product.matchPercent !== null && `넣은 돈의 ${product.matchPercent}%를 정부가 더해 줘요`,
    product.governmentMonthly !== null &&
      `정부가 월 ${koreanWon(product.governmentMonthly)}을 더해 줘요`,
    product.joinUntil && `${koreanDate(product.joinUntil)}까지 가입`,
  ].filter((fact): fact is string => !!fact)
}
