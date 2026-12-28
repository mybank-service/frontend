import { request } from './api'
import { koreanWon } from './format'
import { parseWholeNumber } from './learning'

/** Contract: docs/api/bank-products.md 1장(주택청약). The server decides every rank, score and amount. */
export type Residence = 'SEOUL_BUSAN' | 'METRO' | 'OTHER'
export type HousingRegion = 'REGULATED' | 'CAPITAL' | 'NON_CAPITAL'
export type HousingArea = 'UP_TO_85' | 'UP_TO_102' | 'UP_TO_135' | 'ALL'
export type SavingAccount = 'GENERAL' | 'YOUTH'
export type RankCheckCode =
  | 'ADULT'
  | 'NO_HOME'
  | 'JOIN_PERIOD'
  | 'PAY_COUNT'
  | 'DEPOSIT'
  | 'HOUSEHOLD_HEAD'
  | 'NO_WIN_5_YEARS'
  | 'MAX_ONE_HOME'

export interface HousingPolicy {
  ruleVersion: string
  checkedOn: string
  deposit: {
    minMonthly: number
    maxMonthly: number
    nationalMonthlyCap: number
    prepayMax: number
    depositInsured: boolean
  }
  youth: {
    minMonthly: number
    maxMonthly: number
    minAge: number
    maxAge: number
    serviceYearsMax: number
    incomeMax: number
    joinUntil: string
    preferentialPrincipalCap: number
    preferentialYears: number
    taxFreeSalaryMax: number
    taxFreeInterestCap: number
    taxFreeYearlyPaid: number
  }
  rates: { overMonths: number; general: string; youth: string }[]
  regulatedAreas: { name: string; since: string }[]
  deduction: { salaryMax: number; yearlyCap: number; ratePercent: number }
  upcoming: { effectiveOn: string; code: string }[]
  sources: { title: string; publisher: string; url: string; effectiveOn: string }[]
}

export interface RankInput {
  birthDate: string
  joinedOn: string
  paidCount: number
  balance: number
  residence: Residence
  region: HousingRegion
  householdHead: boolean
  householdHomes: number
  wonWithin5Years: boolean
}
export interface RankCheck {
  code: RankCheckCode
  met: boolean
  required?: number | null
  actual?: number | null
  metOn?: string | null
}
export interface RankSide {
  firstRank: boolean
  availableOn: string | null
  checks: RankCheck[]
}
export interface RankResult {
  ruleVersion: string
  asOf: string
  national: RankSide
  private: RankSide & {
    areas: { area: HousingArea; required: number; met: boolean; shortBy: number }[]
  }
}

export interface ScoreInput {
  birthDate: string
  marriedOn: string | null
  householdOwnsHome: boolean
  homelessSince: string | null
  dependents: number
  joinedOn: string
  spouseJoinedOn: string | null
}
export interface ScoreResult {
  ruleVersion: string
  asOf: string
  total: number
  max: number
  homeless: {
    score: number
    max: number
    from: string | null
    months: number | null
    reason: 'OWNS_HOME' | 'UNDER_30_SINGLE' | null
    nextOn: string | null
    nextScore: number | null
  }
  dependents: { score: number; max: number; count: number }
  account: {
    score: number
    max: number
    own: number
    spouse: number
    countedFrom: string
    months: number
    nextOn: string | null
    nextScore: number | null
  }
}

export interface SavingInput {
  account: SavingAccount
  monthly: number
  months: number
  salary: number | null
  homelessHeadOrSpouse: boolean
}
export interface SavingResult {
  ruleVersion: string
  account: SavingAccount
  rate: string
  paid: number
  interest: number
  tax: number
  payout: number
  nationalRecognized: number
  overCapMonthly: number
  taxFreeApplied: boolean
  taxFreeReason:
    | 'GENERAL_ACCOUNT'
    | 'UNDER_24_MONTHS'
    | 'SALARY_UNKNOWN'
    | 'SALARY_OVER'
    | 'NOT_HOMELESS_HEAD'
    | null
  deduction: {
    eligible: boolean | null
    yearlyPaid: number
    base: number
    amount: number | null
  }
}

export const fetchHousingPolicy = (signal?: AbortSignal) =>
  request<HousingPolicy>('/policy-products/housing-subscription', { signal })
export const calculateRank = (body: RankInput, signal?: AbortSignal) =>
  request<RankResult>('/calculators/housing-rank', { method: 'POST', body, signal })
export const calculateScore = (body: ScoreInput, signal?: AbortSignal) =>
  request<ScoreResult>('/calculators/housing-score', { method: 'POST', body, signal })
/** One result per input, in order. Sent one after another so both share the first CSRF token. */
export async function calculateSavings(bodies: SavingInput[], signal?: AbortSignal) {
  const results: SavingResult[] = []
  for (const body of bodies)
    results.push(
      await request<SavingResult>('/calculators/housing-saving', { method: 'POST', body, signal }),
    )
  return results
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: unknown }
/** Runs one task at a time: starting another aborts the older one, whose outcome becomes null. */
export function latestOnly() {
  let current: AbortController | null = null
  return {
    async run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<Outcome<T> | null> {
      current?.abort()
      const mine = new AbortController()
      current = mine
      try {
        const value = await task(mine.signal)
        return mine.signal.aborted ? null : { ok: true, value }
      } catch (error) {
        return mine.signal.aborted ? null : { ok: false, error }
      }
    },
    cancel: () => current?.abort(),
  }
}

export type YesNo = '' | 'YES' | 'NO'
/** What the reader typed, kept in memory only. The two dates are shared by the rank and score tabs. */
export interface SharedForm {
  birthDate: string
  joinedOn: string
}
export interface RankForm {
  paidCount: string
  balance: string
  residence: Residence | ''
  region: HousingRegion | ''
  householdHead: YesNo
  householdHomes: '' | '0' | '1' | '2'
  wonWithin5Years: YesNo
}
export interface ScoreForm {
  married: YesNo
  marriedOn: string
  spouseAccount: YesNo
  spouseJoinedOn: string
  householdOwnsHome: YesNo
  ownedBefore: YesNo
  homelessSince: string
  dependents: string
}
export interface SavingForm {
  account: SavingAccount | 'BOTH'
  monthly: string
  months: string
  salary: string
  homelessHeadOrSpouse: YesNo
}
export const emptyShared: SharedForm = { birthDate: '', joinedOn: '' }
export const emptyRank: RankForm = {
  paidCount: '',
  balance: '',
  residence: '',
  region: '',
  householdHead: '',
  householdHomes: '',
  wonWithin5Years: '',
}
export const emptyScore: ScoreForm = {
  married: '',
  marriedOn: '',
  spouseAccount: '',
  spouseJoinedOn: '',
  householdOwnsHome: '',
  ownedBefore: '',
  homelessSince: '',
  dependents: '',
}
export const emptySaving: SavingForm = {
  account: 'GENERAL',
  monthly: '',
  months: '24',
  salary: '',
  homelessHeadOrSpouse: '',
}

export type Errors = Record<string, string>
/** The request for a form, or the fields that still have to be filled in, in screen order. */
export type Built<T> = { input: T; errors: null } | { input: null; errors: Errors }

const needDate = '날짜를 입력해 주세요.'
const needChoice = '하나를 골라 주세요.'
const needAmount = '원 단위 정수로 입력해 주세요. 쉼표는 넣어도 됩니다.'
const missing = (checks: [path: string, ok: boolean, message: string][]): Errors | null => {
  const failed = checks.filter(([, ok]) => !ok)
  return failed.length
    ? Object.fromEntries(failed.map(([path, , message]) => [path, message]))
    : null
}

export function buildRank(shared: SharedForm, form: RankForm): Built<RankInput> {
  const paidCount = parseWholeNumber(form.paidCount)
  const balance = parseWholeNumber(form.balance)
  const regulated = form.region === 'REGULATED'
  const errors = missing([
    ['birthDate', !!shared.birthDate, needDate],
    ['joinedOn', !!shared.joinedOn, needDate],
    ['paidCount', paidCount !== null, '납입한 횟수를 정수로 입력해 주세요.'],
    ['balance', balance !== null, needAmount],
    ['residence', !!form.residence, needChoice],
    ['region', !!form.region, needChoice],
    ['householdHomes', !!form.householdHomes, needChoice],
    ['householdHead', !regulated || !!form.householdHead, needChoice],
    ['wonWithin5Years', !regulated || !!form.wonWithin5Years, needChoice],
  ])
  if (errors || paidCount === null || balance === null) return { input: null, errors: errors ?? {} }
  return {
    errors: null,
    input: {
      ...shared,
      paidCount,
      balance,
      residence: form.residence as Residence,
      region: form.region as HousingRegion,
      // Outside regulated areas these two are neither asked nor checked.
      householdHead: regulated && form.householdHead === 'YES',
      householdHomes: Number(form.householdHomes),
      wonWithin5Years: regulated && form.wonWithin5Years === 'YES',
    },
  }
}

export function buildScore(shared: SharedForm, form: ScoreForm): Built<ScoreInput> {
  const dependents = parseWholeNumber(form.dependents)
  const married = form.married === 'YES'
  const spouseAccount = married && form.spouseAccount === 'YES'
  const ownsHome = form.householdOwnsHome === 'YES'
  const ownedBefore = !ownsHome && form.ownedBefore === 'YES'
  const errors = missing([
    ['birthDate', !!shared.birthDate, needDate],
    ['joinedOn', !!shared.joinedOn, needDate],
    ['householdOwnsHome', !!form.householdOwnsHome, needChoice],
    ['ownedBefore', form.householdOwnsHome !== 'NO' || !!form.ownedBefore, needChoice],
    ['homelessSince', !ownedBefore || !!form.homelessSince, needDate],
    ['married', !!form.married, needChoice],
    ['marriedOn', !married || !!form.marriedOn, needDate],
    ['spouseAccount', !married || !!form.spouseAccount, needChoice],
    ['spouseJoinedOn', !spouseAccount || !!form.spouseJoinedOn, needDate],
    ['dependents', dependents !== null, '사람 수를 정수로 입력해 주세요. 없으면 0입니다.'],
  ])
  if (errors || dependents === null) return { input: null, errors: errors ?? {} }
  return {
    errors: null,
    input: {
      ...shared,
      marriedOn: married ? form.marriedOn : null,
      householdOwnsHome: ownsHome,
      homelessSince: ownedBefore ? form.homelessSince : null,
      dependents,
      spouseJoinedOn: spouseAccount ? form.spouseJoinedOn : null,
    },
  }
}

export function buildSaving(form: SavingForm): Built<SavingInput[]> {
  const monthly = parseWholeNumber(form.monthly)
  const months = parseWholeNumber(form.months)
  const salary = form.salary.trim() ? parseWholeNumber(form.salary) : null
  const errors = missing([
    ['monthly', monthly !== null, needAmount],
    ['months', months !== null, '개월 수를 정수로 입력해 주세요.'],
    ['salary', !form.salary.trim() || salary !== null, needAmount],
    ['homelessHeadOrSpouse', !!form.homelessHeadOrSpouse, needChoice],
  ])
  if (errors || monthly === null || months === null) return { input: null, errors: errors ?? {} }
  const accounts: SavingAccount[] = form.account === 'BOTH' ? ['GENERAL', 'YOUTH'] : [form.account]
  return {
    errors: null,
    input: accounts.map((account) => ({
      account,
      monthly,
      months,
      salary,
      homelessHeadOrSpouse: form.homelessHeadOrSpouse === 'YES',
    })),
  }
}

/** 2027-03-01 → 2027년 3월 1일 */
export function koreanDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return `${year}년 ${month}월 ${day}일`
}
/** 86 → 7년 2개월 */
export function monthsText(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [years ? `${years}년` : '', rest || !years ? `${rest}개월` : ''].filter(Boolean).join(' ')
}

const shortfalls: Partial<Record<RankCheckCode, [noun: string, particle: string]>> = {
  ADULT: ['나이', '가'],
  JOIN_PERIOD: ['가입 기간', '이'],
  PAY_COUNT: ['납입 횟수', '가'],
  DEPOSIT: ['예치금', '이'],
}
const obstacles: Partial<Record<RankCheckCode, string>> = {
  NO_HOME: '세대에 집이 있어요',
  MAX_ONE_HOME: '세대에 집이 2채 이상이에요',
  HOUSEHOLD_HEAD: '세대주가 아니에요',
  NO_WIN_5_YEARS: '최근 5년 안에 당첨된 적이 있어요',
}
/** The one-line answer first, then any other reason that waiting or paying more does not fix. */
export function rankAnswer(side: RankSide): string[] {
  if (side.firstRank) return ['1순위예요']
  if (side.availableOn) return [`${koreanDate(side.availableOn)}부터 1순위예요`]
  const failed = side.checks.filter((check) => !check.met).map((check) => check.code)
  const short = failed.flatMap((code) => (shortfalls[code] ? [shortfalls[code]] : []))
  const reasons = failed.flatMap((code) => (obstacles[code] ? [obstacles[code]] : []))
  if (short.length)
    reasons.unshift(`${short.map(([noun]) => noun).join(', ')}${short.at(-1)![1]} 모자라요`)
  return reasons.length ? reasons : ['아직 1순위가 아니에요']
}

/** Days on which a score goes up, earliest first. */
export function nextScores(result: ScoreResult) {
  return [
    { label: '무주택 기간', ...result.homeless },
    { label: '청약통장', ...result.account },
  ]
    .flatMap(({ label, nextOn, nextScore }) =>
      nextOn && nextScore !== null ? [{ label, on: nextOn, score: nextScore }] : [],
    )
    .sort((a, b) => a.on.localeCompare(b.on))
}

/** Row labels of the rate table; the first boundary is "넘게", the later ones are "이상". */
export function rateTerms(rates: HousingPolicy['rates']) {
  return rates.map(({ overMonths }, index) => {
    const next = rates[index + 1]?.overMonths
    if (index === 0 && next !== undefined) return `${next}개월 이하`
    const from = index === 1 ? `${overMonths}개월 넘게` : `${overMonths}개월 이상`
    return next === undefined ? from : `${from} ${next}개월 미만`
  })
}

export function taxFreeText(result: SavingResult, policy: HousingPolicy | null) {
  switch (result.taxFreeReason) {
    case null:
      return '이자에 비과세를 적용했어요. 한도를 넘는 이자에만 세금을 떼요.'
    case 'GENERAL_ACCOUNT':
      return '일반 통장의 이자에는 비과세가 없어요.'
    case 'UNDER_24_MONTHS':
      return '2년을 채우지 않아 비과세를 받지 못해요.'
    case 'SALARY_UNKNOWN':
      return '총급여를 몰라서 비과세를 빼고 계산했어요.'
    case 'SALARY_OVER':
      return policy
        ? `총급여가 ${koreanWon(policy.youth.taxFreeSalaryMax)}을 넘어 비과세를 받지 못해요.`
        : '총급여가 비과세 기준을 넘어요.'
    case 'NOT_HOMELESS_HEAD':
      return '무주택 세대의 세대주나 그 배우자가 아니어서 비과세를 받지 못해요.'
  }
}
