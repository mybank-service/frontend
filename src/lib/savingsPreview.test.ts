import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetCsrf } from './api'
import {
  addRates,
  amountError,
  amountText,
  bestTerm,
  earlyTerminationRows,
  previewRequest,
  rankProducts,
  startPreview,
} from './savingsPreview'
import type { SavingsProduct, SavingsTerm } from './savingsProducts'

const term = (months: number | null, baseRate: string, maxRate = baseRate): SavingsTerm => ({
  months,
  baseRate,
  maxRate,
  simulationCode: null,
})
const product = (code: string, terms: SavingsTerm[], more: Partial<SavingsProduct> = {}) =>
  ({
    code,
    category: 'SAVINGS',
    name: code,
    payment: 'FIXED',
    terms,
    preferentials: [],
    amount: { basis: 'MONTHLY', min: 10000, max: 500000, unit: 10000 },
    age: null,
    ...more,
  }) satisfies SavingsProduct

const salary = product('SAV_SALARY', [term(12, '3.000', '4.100'), term(24, '3.000', '4.100')])
const basic = product('SAV_BASIC', [term(6, '3.000'), term(12, '3.500'), term(24, '3.300')])
const parking = product('PARKING', [term(null, '2.000')], {
  category: 'PARKING',
  payment: 'ANYTIME',
  amount: null,
})

describe('rates and order', () => {
  it('adds rates without decimal error and keeps three places', () => {
    expect(addRates(['3.000', '0.600', '0.300', '0.200'])).toBe('4.100')
    expect(addRates(['0.100', '0.200'])).toBe('0.300')
    expect(addRates(['2.005', '0.010'])).toBe('2.015')
    expect(addRates(['0.000'])).toBe('0.000')
  })
  it('shows the best term, the shorter one when equal', () => {
    expect(bestTerm(basic).months).toBe(12)
    expect(bestTerm(salary).months).toBe(12)
  })
  it('ranks by the highest rate, then the base rate', () => {
    const plain = product('PLAIN', [term(12, '4.100')])
    const codes = (months: number | null) =>
      rankProducts([basic, salary, parking, plain], months).map((entry) => entry.product.code)
    expect(codes(null)).toEqual(['PLAIN', 'SAV_SALARY', 'SAV_BASIC', 'PARKING'])
    expect(codes(24)).toEqual(['SAV_SALARY', 'SAV_BASIC'])
    expect(codes(36)).toEqual([])
    expect(rankProducts([basic], 24)[0].term.baseRate).toBe('3.300')
  })
})

describe('amount limits', () => {
  it('accepts both ends and refuses the rest with the limit of the product', () => {
    expect(amountError(salary, 10000)).toBe('')
    expect(amountError(salary, 500000)).toBe('')
    expect(amountError(salary, 510000)).toBe('1만원부터 50만원까지 넣을 수 있어요.')
    expect(amountError(salary, 0)).toContain('1만원부터')
    expect(amountError(salary, 15000)).toBe('1만원 단위로 입력해 주세요.')
    expect(amountError(salary, null)).toContain('정수')
  })
  it('leaves the parking account to the server', () => {
    expect(amountError(parking, 1)).toBe('')
    expect(amountText(parking)).toBe('제한 없음')
    expect(amountText(salary)).toBe('월 1만원 ~ 50만원')
  })
})

it('lists only early termination steps that fit in the term', () => {
  const rules = [0, 1, 3, 6, 9].map((minMonths) => ({
    minMonths,
    fixedRate: minMonths ? null : '0.100',
    ratioOfContractRate: minMonths ? '0.200' : null,
  }))
  const labels = (months: number) => earlyTerminationRows(rules, months).map((row) => row.label)
  expect(labels(6)).toEqual(['1개월 미만', '1개월 이상 3개월 미만', '3개월 이상 만기 전'])
  expect(labels(12).at(-1)).toBe('9개월 이상 만기 전')
})

describe('preview request', () => {
  const savingsBody = {
    monthlyDeposit: 300000,
    termMonths: 12,
    annualRate: '4.100',
    interestType: 'SIMPLE',
    taxType: 'GENERAL',
  }
  const savingsAnswer = {
    ruleVersion: 'BANK_RULES_V1',
    ...savingsBody,
    totalDeposit: 3600000,
    interest: 79950,
    incomeTax: 11190,
    localTax: 1110,
    totalTax: 12300,
    interestAfterTax: 67650,
    maturityAmount: 3667650,
  }
  let answers: Array<(response: Response) => void>
  const fetch = vi.fn()
  const calls = () => fetch.mock.calls.filter(([url]) => !String(url).endsWith('/auth/csrf'))
  beforeEach(() => {
    vi.useFakeTimers()
    resetCsrf()
    answers = []
    fetch.mockReset().mockImplementation((url: string) =>
      url.endsWith('/auth/csrf')
        ? Promise.resolve(Response.json({ token: 'token', headerName: 'X-CSRF-TOKEN' }))
        : // Ignores the abort signal on purpose: a late answer must be dropped anyway.
          new Promise<Response>((resolve) => answers.push(resolve)),
    )
    vi.stubGlobal('fetch', fetch)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const request = previewRequest(salary, salary.terms[0], 300000, '4.100')

  it('sends the savings body with the CSRF token and reads the statement', async () => {
    const done = vi.fn()
    startPreview(request, done)
    expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(400)
    const [url, init] = calls()[0]
    expect(url).toBe('/api/v1/calculators/savings')
    expect(JSON.parse(init.body)).toEqual(savingsBody)
    expect(init.headers['X-CSRF-TOKEN']).toBe('token')
    answers[0](Response.json(savingsAnswer))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toHaveBeenCalledExactlyOnceWith({
      preview: {
        ruleVersion: 'BANK_RULES_V1',
        months: 12,
        annualRate: '4.100',
        paid: 3600000,
        interest: 79950,
        tax: 12300,
        interestAfterTax: 67650,
        payout: 3667650,
      },
    })
  })
  it('asks for one month of a deposit for the parking account', () => {
    expect(previewRequest(parking, parking.terms[0], 10000000, '2.000')).toEqual({
      kind: 'deposit',
      body: {
        principal: 10000000,
        termMonths: 1,
        annualRate: '2.000',
        interestType: 'SIMPLE',
        taxType: 'GENERAL',
      },
    })
  })
  it('sends only the last of several quick changes', async () => {
    const first = startPreview(request, vi.fn())
    await vi.advanceTimersByTimeAsync(100)
    first()
    startPreview(previewRequest(salary, salary.terms[0], 400000, '4.100'), vi.fn())
    await vi.advanceTimersByTimeAsync(400)
    expect(calls().map(([, init]) => JSON.parse(init.body).monthlyDeposit)).toEqual([400000])
  })
  it('drops a late answer and a late failure after the condition changed', async () => {
    const old = vi.fn()
    const latest = vi.fn()
    const cancel = startPreview(request, old)
    await vi.advanceTimersByTimeAsync(400)
    cancel()
    startPreview(previewRequest(salary, salary.terms[0], 400000, '4.100'), latest)
    await vi.advanceTimersByTimeAsync(400)
    answers[1](Response.json({ ...savingsAnswer, totalDeposit: 4800000 }))
    await vi.advanceTimersByTimeAsync(0)
    answers[0](Response.json(savingsAnswer))
    await vi.advanceTimersByTimeAsync(0)
    expect(old).not.toHaveBeenCalled()
    expect(latest).toHaveBeenCalledTimes(1)
    expect(latest.mock.calls[0][0].preview.paid).toBe(4800000)
  })
  it('reports a refused calculation with its field message', async () => {
    const done = vi.fn()
    startPreview(request, done)
    await vi.advanceTimersByTimeAsync(400)
    answers[0](
      Response.json(
        { code: 'VALIDATION_ERROR', message: '확인', fieldErrors: { monthlyDeposit: '범위' } },
        { status: 400 },
      ),
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(done.mock.calls[0][0].error).toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { monthlyDeposit: '범위' },
    })
  })
})
