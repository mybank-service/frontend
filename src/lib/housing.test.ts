import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, resetCsrf } from './api'
import {
  buildRank,
  buildSaving,
  buildScore,
  calculateRank,
  calculateSavings,
  emptyRank,
  emptySaving,
  emptyScore,
  emptyShared,
  fetchHousingPolicy,
  latestOnly,
  monthsText,
  nextScores,
  rankAnswer,
  rateTerms,
  type RankCheck,
  type RankInput,
  type ScoreResult,
} from './housing'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const csrf = () => json({ token: 'token-1', headerName: 'X-CSRF-TOKEN' })
afterEach(() => {
  resetCsrf()
  vi.unstubAllGlobals()
})

const shared = { birthDate: '1995-03-01', joinedOn: '2022-05-10' }
const rankForm = {
  ...emptyRank,
  paidCount: '24',
  balance: '6,000,000',
  residence: 'SEOUL_BUSAN',
  region: 'REGULATED',
  householdHead: 'YES',
  householdHomes: '0',
  wonWithin5Years: 'NO',
} as const
const rankInput: RankInput = {
  birthDate: '1995-03-01',
  joinedOn: '2022-05-10',
  paidCount: 24,
  balance: 6000000,
  residence: 'SEOUL_BUSAN',
  region: 'REGULATED',
  householdHead: true,
  householdHomes: 0,
  wonWithin5Years: false,
}

describe('request bodies', () => {
  it('builds the contract example for the rank check', () => {
    expect(buildRank(shared, rankForm)).toEqual({ input: rankInput, errors: null })
  })
  it('asks for household head and past wins only in regulated areas', () => {
    const unanswered = { ...rankForm, householdHead: '', wonWithin5Years: '' } as const
    expect(Object.keys(buildRank(shared, unanswered).errors ?? {})).toEqual([
      'householdHead',
      'wonWithin5Years',
    ])
    expect(buildRank(shared, { ...unanswered, region: 'CAPITAL' }).input).toMatchObject({
      region: 'CAPITAL',
      householdHead: false,
      wonWithin5Years: false,
    })
  })
  it('lists every blank field instead of assuming an answer', () => {
    expect(Object.keys(buildRank(emptyShared, emptyRank).errors ?? {})).toEqual([
      'birthDate',
      'joinedOn',
      'paidCount',
      'balance',
      'residence',
      'region',
      'householdHomes',
    ])
    expect(Object.keys(buildScore(emptyShared, emptyScore).errors ?? {})).toEqual([
      'birthDate',
      'joinedOn',
      'householdOwnsHome',
      'married',
      'dependents',
    ])
  })
  it('builds the contract example for the score', () => {
    const form = {
      married: 'YES',
      marriedOn: '2014-05-01',
      spouseAccount: 'YES',
      spouseJoinedOn: '2023-12-28',
      householdOwnsHome: 'NO',
      ownedBefore: 'YES',
      homelessSince: '2019-10-28',
      dependents: '2',
    } as const
    const dates = { birthDate: '1985-01-01', joinedOn: '2016-09-28' }
    expect(buildScore(dates, form).input).toEqual({
      ...dates,
      marriedOn: '2014-05-01',
      householdOwnsHome: false,
      homelessSince: '2019-10-28',
      dependents: 2,
      spouseJoinedOn: '2023-12-28',
    })
    // Answers to questions that are no longer on the screen are not sent.
    expect(
      buildScore(dates, { ...form, married: 'NO', householdOwnsHome: 'YES' }).input,
    ).toMatchObject({ marriedOn: null, homelessSince: null, spouseJoinedOn: null })
  })
  it('sends the same saving input for both accounts and an unknown salary as null', () => {
    const form = { ...emptySaving, monthly: '250,000', homelessHeadOrSpouse: 'YES' } as const
    const general = {
      account: 'GENERAL',
      monthly: 250000,
      months: 24,
      salary: null,
      homelessHeadOrSpouse: true,
    }
    expect(buildSaving(form).input).toEqual([general])
    expect(buildSaving({ ...form, account: 'BOTH' }).input).toEqual([
      general,
      { ...general, account: 'YOUTH' },
    ])
    expect(buildSaving({ ...form, salary: '많음' }).errors).toHaveProperty('salary')
  })
})

describe('API calls', () => {
  it('reads the public policy and posts the rank input with the CSRF token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ ruleVersion: 'HOUSING_SUBSCRIPTION_V1' }))
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(json({ ruleVersion: 'HOUSING_SUBSCRIPTION_V1' }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchHousingPolicy()
    await calculateRank(rankInput)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/policy-products/housing-subscription')
    const [path, options] = fetchMock.mock.calls[2]
    expect(path).toBe('/api/v1/calculators/housing-rank')
    expect(options.headers['X-CSRF-TOKEN']).toBe('token-1')
    expect(JSON.parse(options.body)).toEqual(rankInput)
  })
  it('compares both accounts with one CSRF token, in order', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(json({ account: 'GENERAL' }))
      .mockResolvedValueOnce(json({ account: 'YOUTH' }))
    vi.stubGlobal('fetch', fetchMock)
    const built = buildSaving({
      ...emptySaving,
      account: 'BOTH',
      monthly: '250000',
      homelessHeadOrSpouse: 'NO',
    })
    const results = await calculateSavings(built.input!)
    expect(results.map((result) => result.account)).toEqual(['GENERAL', 'YOUTH'])
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})

describe('latest answer only', () => {
  it('drops an older answer that arrives after a newer one', async () => {
    const latest = latestOnly()
    let finishOld = (_: string) => {}
    const old = latest.run(() => new Promise<string>((resolve) => (finishOld = resolve)))
    const recent = latest.run(async () => 'new')
    expect(await recent).toEqual({ ok: true, value: 'new' })
    finishOld('old')
    expect(await old).toBeNull()
  })
  it('hands over the failure of the current request and hides a cancelled one', async () => {
    const latest = latestOnly()
    const failure = new ApiError('VALIDATION_ERROR', '확인', 400)
    expect(await latest.run(() => Promise.reject(failure))).toEqual({ ok: false, error: failure })
    const left = latest.run(
      (signal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    )
    latest.cancel()
    expect(await left).toBeNull()
  })
})

describe('answers in words', () => {
  const check = (code: RankCheck['code'], met = false): RankCheck => ({ code, met })
  it('says yes, says when, or says what is missing', () => {
    expect(rankAnswer({ firstRank: true, availableOn: '2024-05-10', checks: [] })).toEqual([
      '1순위예요',
    ])
    expect(
      rankAnswer({
        firstRank: false,
        availableOn: '2027-03-01',
        checks: [check('JOIN_PERIOD')],
      }),
    ).toEqual(['2027년 3월 1일부터 1순위예요'])
    expect(
      rankAnswer({
        firstRank: false,
        availableOn: null,
        checks: [
          check('ADULT', true),
          check('JOIN_PERIOD'),
          check('PAY_COUNT'),
          check('HOUSEHOLD_HEAD'),
        ],
      }),
    ).toEqual(['가입 기간, 납입 횟수가 모자라요', '세대주가 아니에요'])
    expect(rankAnswer({ firstRank: false, availableOn: null, checks: [check('DEPOSIT')] })).toEqual(
      ['예치금이 모자라요'],
    )
  })
  it('orders the days a score goes up and skips scores at their maximum', () => {
    const result = {
      homeless: { nextOn: '2027-10-28', nextScore: 18 },
      account: { nextOn: '2027-09-28', nextScore: 16 },
    } as ScoreResult
    expect(nextScores(result).map(({ on, score }) => [on, score])).toEqual([
      ['2027-09-28', 16],
      ['2027-10-28', 18],
    ])
    result.account.nextOn = result.account.nextScore = null
    expect(nextScores(result)).toHaveLength(1)
  })
  it('reads months and rate terms', () => {
    expect(['86', '24', '5', '0'].map((months) => monthsText(Number(months)))).toEqual([
      '7년 2개월',
      '2년',
      '5개월',
      '0개월',
    ])
    const rates = [0, 1, 12, 24].map((overMonths) => ({ overMonths, general: '0', youth: '0' }))
    expect(rateTerms(rates)).toEqual([
      '1개월 이하',
      '1개월 넘게 12개월 미만',
      '12개월 이상 24개월 미만',
      '24개월 이상',
    ])
  })
})
