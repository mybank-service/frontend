import { koreanWon } from './format'
import {
  calculate,
  type DepositInput,
  type DepositResult,
  type EarlyTerminationRule,
  type SavingsInput,
  type SavingsResult,
} from './learning'
import type { SavingsProduct, SavingsTerm } from './savingsProducts'

/** Rates are added in thousandths of a percent so that 0.1 + 0.2 stays exact. */
const thousandths = (rate: string) => Math.round(Number(rate) * 1000)

export function addRates(rates: string[]): string {
  const sum = rates.reduce((total, rate) => total + thousandths(rate), 0)
  return `${Math.floor(sum / 1000)}.${String(sum % 1000).padStart(3, '0')}`
}

const byRate = (a: SavingsTerm, b: SavingsTerm) =>
  thousandths(b.maxRate) - thousandths(a.maxRate) ||
  thousandths(b.baseRate) - thousandths(a.baseRate)

/** The term with the highest rate; the shorter one when two terms pay the same. */
export const bestTerm = (product: SavingsProduct) =>
  [...product.terms].sort((a, b) => byRate(a, b) || (a.months ?? 0) - (b.months ?? 0))[0]

/** Products offering the chosen term (any term when null), each with the term to show, best first. */
export const rankProducts = (products: SavingsProduct[], months: number | null) =>
  products
    .map((product) => ({
      product,
      term:
        months === null
          ? bestTerm(product)
          : product.terms.find((candidate) => candidate.months === months),
    }))
    .filter((entry): entry is { product: SavingsProduct; term: SavingsTerm } => !!entry.term)
    .sort((a, b) => byRate(a.term, b.term))

export function amountText({ amount }: SavingsProduct) {
  if (!amount) return '제한 없음'
  return `${amount.basis === 'MONTHLY' ? '월 ' : ''}${koreanWon(amount.min)} ~ ${koreanWon(amount.max)}`
}

/** Why the amount cannot join this product, or an empty string. */
export function amountError({ amount }: SavingsProduct, value: number | null) {
  if (value === null) return '원 단위 정수로 입력해 주세요. 쉼표는 넣어도 돼요.'
  if (!amount) return ''
  if (value < amount.min || value > amount.max)
    return `${koreanWon(amount.min)}부터 ${koreanWon(amount.max)}까지 넣을 수 있어요.`
  return value % amount.unit ? `${koreanWon(amount.unit)} 단위로 입력해 주세요.` : ''
}

/** Rows of the early termination table that can happen before the given term ends. */
export function earlyTerminationRows(rules: EarlyTerminationRule[], months: number) {
  const reachable = rules.filter((rule) => rule.minMonths < months)
  return reachable.map((rule, index) => {
    const next = reachable[index + 1]
    const from = rule.minMonths ? `${rule.minMonths}개월 이상` : ''
    const to = next ? `${next.minMonths}개월 미만` : '만기 전'
    return { rule, label: [from, to].filter(Boolean).join(' ') }
  })
}

export type PreviewRequest =
  { kind: 'deposit'; body: DepositInput } | { kind: 'savings'; body: SavingsInput }
export interface Preview {
  ruleVersion: string
  months: number
  annualRate: string
  paid: number
  interest: number
  tax: number
  interestAfterTax: number
  payout: number
}

/** The parking account has no maturity, so its preview covers one month. */
export function previewRequest(
  product: SavingsProduct,
  term: SavingsTerm,
  amount: number,
  annualRate: string,
): PreviewRequest {
  const terms = {
    termMonths: term.months ?? 1,
    annualRate,
    interestType: 'SIMPLE',
    taxType: 'GENERAL',
  } as const
  return product.category === 'SAVINGS'
    ? { kind: 'savings', body: { monthlyDeposit: amount, ...terms } }
    : { kind: 'deposit', body: { principal: amount, ...terms } }
}

const toPreview = (result: DepositResult | SavingsResult): Preview => ({
  ruleVersion: result.ruleVersion,
  months: result.termMonths,
  annualRate: result.annualRate,
  paid: 'principal' in result ? result.principal : result.totalDeposit,
  interest: result.interest,
  tax: result.totalTax,
  interestAfterTax: result.interestAfterTax,
  payout: result.maturityAmount,
})

/**
 * Asks the server for the preview after a short pause in typing. The returned cleanup cancels it,
 * and a cancelled request never reports, so an older answer cannot replace a newer one.
 */
export function startPreview(
  request: PreviewRequest,
  onDone: (outcome: { preview: Preview } | { error: unknown }) => void,
  delay = 350,
) {
  const controller = new AbortController()
  const { signal } = controller
  const timer = setTimeout(() => {
    const answer: Promise<DepositResult | SavingsResult> =
      request.kind === 'deposit'
        ? calculate('deposit', request.body, signal)
        : calculate('savings', request.body, signal)
    answer.then(
      (result) => {
        if (!signal.aborted) onDone({ preview: toPreview(result) })
      },
      (error: unknown) => {
        if (!signal.aborted) onDone({ error })
      },
    )
  }, delay)
  return () => {
    clearTimeout(timer)
    controller.abort()
  }
}
