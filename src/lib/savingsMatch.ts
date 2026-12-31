import { request } from './api'
import { parseWholeNumber } from './learning'
import type { MonthFlow } from './monthFlow'
import type { PreferentialCode } from './savingsProducts'

/** Contract: docs/api/bank-products.md 4장. The server does every interest and age calculation. */
export type MatchMonths = '6' | '12' | '24' | '36'
/** The youth rate follows from the birth date, so it is never sent as a condition. */
export type MatchCondition = Exclude<PreferentialCode, 'YOUTH'>
export interface MatchInput {
  monthlyIncome: number
  monthlySpend: number
  cash: number | null
  /** null asks for the suggested amount. */
  monthly: number | null
  months: number
  birthDate: string | null
  conditions: MatchCondition[]
}
export interface MatchProduct {
  code: string
  rate: string
  monthly: number
  /** What the product cannot take each month; counted at the parking account rate. */
  restMonthly: number
  netInterest: number
  restNetInterest: number
  totalNetInterest: number
  metConditions: PreferentialCode[]
  missedConditions: { code: PreferentialCode; rate: string; extraNetInterest: number }[]
}
export interface MatchResult {
  ruleVersion: string
  surplus: number
  suggestedMonthly: number
  monthly: number
  months: number
  notice: 'NO_SURPLUS' | 'TOO_SMALL' | 'OVER_SURPLUS' | null
  emergency: { target: number; current: number | null; shortBy: number | null }
  products: MatchProduct[]
  excluded: { code: string; reason: 'TERM' | 'AGE' | 'AGE_UNKNOWN' }[]
  combination: {
    lines: { code: string; monthly: number; rate: string; netInterest: number }[]
    totalNetInterest: number
  }
  baseline: { code: string; rate: string; netInterest: number; difference: number }
}

export const fetchMatch = (body: MatchInput, signal?: AbortSignal) =>
  request<MatchResult>('/calculators/savings-match', { method: 'POST', body, signal })

export const periodLabels: Record<MatchMonths, string> = {
  '6': '6개월',
  '12': '1년',
  '24': '2년',
  '36': '3년',
}
export const periodText = (months: number) =>
  periodLabels[String(months) as MatchMonths] ?? `${months}개월`

/** Everything typed on the screen, kept in component memory only. */
export interface MatchForm {
  monthlyIncome: string
  monthlySpend: string
  cash: string
  monthly: string
  months: MatchMonths
  birthDate: string
  conditions: MatchCondition[]
}
/** What was left on the screen, for coming back to it during the same visit. */
export interface SavedMatch {
  /** The bank numbers it started from; other numbers start the screen over. */
  flow: string
  form: MatchForm
  result: MatchResult | null
}
/** Lives in the app's memory only: never in the address, the history state or browser storage. */
export interface MatchMemory {
  current?: SavedMatch
}
const typed = (amount: number) => Math.max(0, amount).toLocaleString('ko-KR')
export const startForm = (flow?: MonthFlow): MatchForm => ({
  monthlyIncome: flow ? typed(flow.income) : '',
  monthlySpend: flow ? typed(flow.spend) : '',
  cash: flow && flow.cash !== null ? typed(flow.cash) : '',
  monthly: '',
  months: '12',
  birthDate: '',
  conditions: [],
})

/**
 * Turns the form into a request body. The body is null while income or spending is blank or
 * something cannot be read; a blank required field is not an error, only not ready yet.
 */
export function readForm(
  form: MatchForm,
  today: string,
): { body: MatchInput | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  const amount = (path: 'monthlyIncome' | 'monthlySpend' | 'cash' | 'monthly') => {
    if (!form[path].trim()) return null
    const value = parseWholeNumber(form[path])
    if (value === null) errors[path] = '원 단위 숫자로 입력해 주세요. 쉼표는 넣어도 됩니다.'
    return value
  }
  const monthlyIncome = amount('monthlyIncome')
  const monthlySpend = amount('monthlySpend')
  const cash = amount('cash')
  const monthly = amount('monthly')
  if (monthly !== null && (monthly === 0 || monthly % 10_000 !== 0))
    errors.monthly = '1만원 이상, 1만원 단위로 입력해 주세요.'
  // A date being typed passes through years such as 0019.
  if (form.birthDate && (form.birthDate < '1900-01-01' || form.birthDate > today))
    errors.birthDate = '생년월일을 확인해 주세요.'
  if (monthlyIncome === null || monthlySpend === null || Object.keys(errors).length > 0)
    return { body: null, errors }
  return {
    body: {
      monthlyIncome,
      monthlySpend,
      cash,
      monthly,
      months: Number(form.months),
      birthDate: form.birthDate || null,
      conditions: form.conditions,
    },
    errors,
  }
}

export type MatchState =
  /** Not ready to ask. As in `pending`, the last answer stays visible but dimmed. */
  | { status: 'idle'; result: MatchResult | null }
  | { status: 'pending'; result: MatchResult | null }
  | { status: 'done'; result: MatchResult }
  | { status: 'failed'; error: unknown }

/**
 * Waits until typing pauses, then asks once. Each new input cancels the wait and the request
 * before it, so an older answer can never replace a newer one.
 */
export function createMatcher(
  onChange: (state: MatchState) => void,
  delay = 400,
  send: typeof fetchMatch = fetchMatch,
  last: MatchResult | null = null,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  function stop() {
    clearTimeout(timer)
    controller?.abort()
  }
  async function ask(body: MatchInput) {
    const current = new AbortController()
    controller = current
    try {
      const result = await send(body, current.signal)
      if (current.signal.aborted) return
      last = result
      onChange({ status: 'done', result })
    } catch (error) {
      if (current.signal.aborted) return
      last = null
      onChange({ status: 'failed', error })
    }
  }
  return {
    /** null means the form is not ready, so nothing is asked. */
    update(body: MatchInput | null, now = false) {
      stop()
      if (!body) return onChange({ status: 'idle', result: last })
      onChange({ status: 'pending', result: last })
      timer = setTimeout(() => void ask(body), now ? 0 : delay)
    },
    stop,
  }
}

export const conditionIf: Record<PreferentialCode, string> = {
  SALARY_TRANSFER: '급여이체를 하면',
  CARD_SPEND: '카드 실적을 채우면',
  AUTO_TRANSFER: '자동이체로 납입하면',
  FIRST_DEAL: '첫 거래라면',
  FULL_PAYMENT: '빠짐없이 납입하면',
  YOUTH: '청년이라면',
  HOUSING_ACCOUNT: '청약통장이 있으면',
}
export const excludedText = (reason: MatchResult['excluded'][number]['reason'], months: number) =>
  ({
    TERM: `${periodText(months)} 동안 모으는 상품이 아니에요`,
    AGE: '가입할 수 있는 나이가 아니에요',
    AGE_UNKNOWN: '나이 조건이 있어요. 생년월일을 넣으면 확인해요',
  })[reason]
