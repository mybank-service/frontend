import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../types'
import { recheckAccount, watchReturn } from './accountCheck'
import { request, resetCsrf } from './api'

const a: User = { id: 'a', name: '가 고객', email: 'a@example.com', role: 'CUSTOMER' }
const b: User = { id: 'b', name: '나 고객', email: 'b@example.com', role: 'CUSTOMER' }
const signal = () => new AbortController().signal

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget())
  resetCsrf()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('recheckAccount', () => {
  const answer = (response: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(response))

  it('returns the account another tab signed in to', async () => {
    answer(async () => Response.json(b))
    expect(await recheckAccount(() => a, signal())).toEqual(b)
  })

  it('drops the CSRF token of the previous account', async () => {
    const fetch = vi.fn(async (url: string) =>
      Response.json(url.endsWith('/csrf') ? { token: 't', headerName: 'X-CSRF-TOKEN' } : b),
    )
    vi.stubGlobal('fetch', fetch)
    const tokens = () => fetch.mock.calls.filter(([url]) => url.endsWith('/csrf')).length
    await request('/x', { method: 'POST' })
    await recheckAccount(() => b, signal())
    await request('/x', { method: 'POST' })
    expect(tokens()).toBe(1)
    await recheckAccount(() => a, signal())
    await request('/x', { method: 'POST' })
    expect(tokens()).toBe(2)
  })

  it('returns nobody and reports the ended session after a sign-out', async () => {
    const unauthorized = vi.fn()
    window.addEventListener('mybank:unauthorized', unauthorized)
    answer(async () => Response.json({}, { status: 401 }))
    expect(await recheckAccount(() => a, signal())).toBeNull()
    expect(unauthorized).toHaveBeenCalledTimes(1)
  })

  it('keeps the same object for the same account', async () => {
    answer(async () => Response.json({ ...a }))
    expect(await recheckAccount(() => a, signal())).toBe(a)
  })

  it.each([
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
    ['a 500', async () => Response.json({}, { status: 500 })],
    ['a 503 page', async () => new Response('<html>', { status: 503 })],
    ['a 200 that is not JSON', async () => new Response('<html>')],
  ])('keeps the account after %s', async (_, response) => {
    const unauthorized = vi.fn()
    window.addEventListener('mybank:unauthorized', unauthorized)
    answer(response)
    expect(await recheckAccount(() => a, signal())).toBe(a)
    expect(unauthorized).not.toHaveBeenCalled()
  })

  it('does not end the session when a cancelled check comes back as 401', async () => {
    const unauthorized = vi.fn()
    window.addEventListener('mybank:unauthorized', unauthorized)
    const controller = new AbortController()
    answer(async () => {
      controller.abort()
      return Response.json({}, { status: 401 })
    })
    expect(await recheckAccount(() => b, controller.signal)).toBe(b)
    expect(unauthorized).not.toHaveBeenCalled()
  })
})

describe('watchReturn', () => {
  let page: EventTarget & { hidden: boolean; hasFocus: () => boolean }
  const show = (visible: boolean) => {
    page.hidden = !visible
    page.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event(visible ? 'focus' : 'blur'))
  }
  beforeEach(() => {
    vi.useFakeTimers()
    page = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true })
    vi.stubGlobal('document', page)
  })

  it('checks once per return and never while the tab just stays open', () => {
    const check = vi.fn()
    watchReturn(check)
    window.dispatchEvent(new Event('focus'))
    vi.advanceTimersByTime(600_000)
    expect(check).not.toHaveBeenCalled()
    show(false)
    expect(check).not.toHaveBeenCalled()
    show(true)
    vi.advanceTimersByTime(600_000)
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('joins quick returns into one later check instead of losing the last one', () => {
    const check = vi.fn()
    watchReturn(check)
    for (let i = 0; i < 10; i++) {
      show(false)
      show(true)
    }
    expect(check).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(3000)
    expect(check).toHaveBeenCalledTimes(2)
  })

  it('waits for the next return when the reader has left again, and stops when released', () => {
    const check = vi.fn()
    const stop = watchReturn(check)
    show(false)
    show(true)
    show(false)
    show(true)
    show(false)
    vi.advanceTimersByTime(60_000)
    expect(check).toHaveBeenCalledTimes(1)
    show(true)
    expect(check).toHaveBeenCalledTimes(2)
    show(false)
    stop()
    show(true)
    vi.advanceTimersByTime(60_000)
    expect(check).toHaveBeenCalledTimes(2)
  })
})
