import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, resetCsrf } from './api'
import {
  createMatcher,
  fetchMatch,
  readForm,
  startForm,
  type MatchInput,
  type MatchResult,
  type MatchState,
} from './savingsMatch'

const today = '2026-12-28'
const flow = { month: '2026-11', income: 2800000, spend: 1900000, cash: 3000000, sample: false }
const body = readForm(startForm(flow), today).body!
const answer = (monthly: number) => ({ monthly }) as MatchResult

describe('저축 추천 입력', () => {
  it('넘어온 한 달 흐름으로 요청 본문을 만든다', () => {
    const form = {
      ...startForm(flow),
      birthDate: '1997-05-01',
      conditions: ['SALARY_TRANSFER', 'AUTO_TRANSFER'] as MatchInput['conditions'],
    }
    expect(readForm(form, today)).toEqual({
      body: {
        monthlyIncome: 2800000,
        monthlySpend: 1900000,
        cash: 3000000,
        monthly: null,
        months: 12,
        birthDate: '1997-05-01',
        conditions: ['SALARY_TRANSFER', 'AUTO_TRANSFER'],
      },
      errors: {},
    })
  })
  it('모르는 잔액은 0원이 아니라 빈칸으로 둔다', () => {
    const form = startForm({ ...flow, cash: null })
    expect(form.cash).toBe('')
    expect(readForm(form, today).body?.cash).toBeNull()
  })
  it('수입이나 지출이 비면 오류 없이 기다린다', () => {
    expect(readForm(startForm(), today)).toEqual({ body: null, errors: {} })
  })
  it.each([
    ['monthlyIncome', '이백만'],
    ['cash', '-1'],
    ['monthly', '635000'],
    ['monthly', '0'],
    ['birthDate', '0019-05-01'],
    ['birthDate', '2026-12-29'],
  ])('%s에 %s를 넣으면 요청하지 않고 그 칸에 알린다', (path, value) => {
    const { body, errors } = readForm({ ...startForm(flow), [path]: value }, today)
    expect(body).toBeNull()
    expect(Object.keys(errors)).toEqual([path])
  })
})

describe('저축 추천 요청', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    resetCsrf()
  })
  it('CSRF 토큰을 받아 본문을 그대로 보낸다', async () => {
    const fetch = vi.fn(async (url: string, _: RequestInit) =>
      Response.json(
        url.endsWith('/auth/csrf') ? { token: 't', headerName: 'X-CSRF-TOKEN' } : answer(630000),
      ),
    )
    vi.stubGlobal('fetch', fetch)
    expect((await fetchMatch(body)).monthly).toBe(630000)
    const [url, options] = fetch.mock.calls[1]
    expect(url).toBe('/api/v1/calculators/savings-match')
    expect(options).toMatchObject({ method: 'POST', headers: { 'X-CSRF-TOKEN': 't' } })
    expect(JSON.parse(options.body as string)).toEqual(body)
  })
})

describe('입력을 모아 한 번만 계산하기', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  function setup() {
    const states: MatchState[] = []
    const calls: {
      body: MatchInput
      signal: AbortSignal
      resolve: (result: MatchResult) => void
      reject: (error: unknown) => void
    }[] = []
    const matcher = createMatcher(
      (state) => states.push(state),
      400,
      (body, signal) =>
        new Promise((resolve, reject) => calls.push({ body, signal: signal!, resolve, reject })),
    )
    return { states, calls, matcher }
  }

  it('입력이 이어지면 마지막 값으로 한 번만 묻는다', async () => {
    const { calls, matcher } = setup()
    for (const monthlyIncome of [2, 28, 280]) {
      matcher.update({ ...body, monthlyIncome })
      await vi.advanceTimersByTimeAsync(399)
    }
    expect(calls).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(calls.map((call) => call.body.monthlyIncome)).toEqual([280])
  })
  it('늦게 온 이전 응답과 이전 오류는 새 결과를 덮지 않는다', async () => {
    const { states, calls, matcher } = setup()
    for (let i = 0; i < 3; i++) {
      matcher.update(body)
      await vi.advanceTimersByTimeAsync(400)
    }
    expect(calls.map((call) => call.signal.aborted)).toEqual([true, true, false])
    calls[2].resolve(answer(3))
    await vi.advanceTimersByTimeAsync(0)
    calls[0].resolve(answer(1))
    calls[1].reject(new Error('늦은 오류'))
    await vi.advanceTimersByTimeAsync(0)
    expect(states.at(-1)).toEqual({ status: 'done', result: answer(3) })
  })
  it('다시 계산하는 동안과 입력을 고치는 동안 이전 결과를 남긴다', async () => {
    const { states, calls, matcher } = setup()
    matcher.update(body, true)
    await vi.advanceTimersByTimeAsync(0)
    calls[0].resolve(answer(1))
    await vi.advanceTimersByTimeAsync(0)
    matcher.update(body)
    expect(states.at(-1)).toEqual({ status: 'pending', result: answer(1) })
    matcher.update(null)
    expect(states.at(-1)).toEqual({ status: 'idle', result: answer(1) })
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toHaveLength(1)
  })
  it('돌아온 화면은 남겨 둔 결과를 보여 주며 다시 계산한다', () => {
    const states: MatchState[] = []
    const send = () => new Promise<MatchResult>(() => {})
    createMatcher((state) => states.push(state), 400, send, answer(1)).update(body, true)
    expect(states).toEqual([{ status: 'pending', result: answer(1) }])
  })
  it('실패하면 오류를 알리고 다시 물을 수 있다', async () => {
    const { states, calls, matcher } = setup()
    const error = new ApiError('NETWORK_ERROR', '연결하지 못했습니다.')
    matcher.update(body, true)
    await vi.advanceTimersByTimeAsync(0)
    calls[0].reject(error)
    await vi.advanceTimersByTimeAsync(0)
    expect(states.at(-1)).toEqual({ status: 'failed', error })
    matcher.update(body, true)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toHaveLength(2)
  })
  it('화면을 떠나면 기다리던 요청과 보낸 요청을 모두 멈춘다', async () => {
    const { states, calls, matcher } = setup()
    matcher.update(body)
    matcher.stop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toHaveLength(0)
    matcher.update(body, true)
    await vi.advanceTimersByTimeAsync(0)
    matcher.stop()
    const count = states.length
    calls[0].resolve(answer(1))
    await vi.advanceTimersByTimeAsync(0)
    expect(states).toHaveLength(count)
  })
})
