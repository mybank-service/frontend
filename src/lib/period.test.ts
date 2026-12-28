import { describe, expect, it } from 'vitest'
import { monthLength, periodDays, shiftMonth } from './period'
import type { Expense } from './spending'

const on = (day: number): Expense => ({
  id: String(day),
  day,
  category: '식비',
  merchant: '가',
  amount: 100,
})
const today = new Date(2026, 11, 10)

describe('periodDays', () => {
  it('uses the whole month once it has ended', () => {
    expect(periodDays('2026-11', [on(3)], today)).toBe(30)
    expect(periodDays('2028-02', [on(3)], today)).toBe(29)
  })

  it('stops at today while the month is in progress', () => {
    expect(periodDays('2026-12', [on(3)], today)).toBe(10)
    expect(periodDays('2026-12', [on(1)], new Date(2026, 11, 1))).toBe(1)
  })

  it('keeps expenses dated after today', () => {
    expect(periodDays('2026-12', [on(25), on(3)], today)).toBe(25)
  })

  it('does not confuse the same month of another year', () => {
    expect(periodDays('2025-12', [on(3)], today)).toBe(31)
  })
})

describe('month helpers', () => {
  it('moves across years', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-11', 2)).toBe('2027-01')
    expect(shiftMonth('2026-11', 0)).toBe('2026-11')
  })

  it('knows month lengths', () => {
    expect(['2026-02', '2028-02', '2026-04', '2026-12'].map(monthLength)).toEqual([28, 29, 30, 31])
  })
})
