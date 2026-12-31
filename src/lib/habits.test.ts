import { describe, expect, it } from 'vitest'
import { habits } from './habits'
import { samples } from './spending'
import type { Category, Expense } from './spending'

const expense = (day: number, category: Category, merchant: string, amount: number): Expense => ({
  id: `${day}-${merchant}-${amount}`,
  day,
  category,
  merchant,
  amount,
})

describe('habits', () => {
  it('analyses December against the same days of November', () => {
    expect(habits(samples['2026-12'], samples['2026-11'], 27)).toEqual({
      frequent: { merchant: '모퉁이커피', count: 6, total: 33_600 },
      change: { category: '쇼핑', delta: -134_000 },
      activeDays: 27,
      dailyAverage: 47_578,
    })
  })

  it('omits optional results for empty months', () => {
    expect(habits([], [], 10)).toStrictEqual({ activeDays: 0, dailyAverage: 0 })
  })

  it('returns a zero average when there are no days', () => {
    const rows = [expense(1, '식비', '가', 100)]
    expect(habits(rows, rows, 0)).toStrictEqual({ activeDays: 0, dailyAverage: 0 })
  })

  it('omits change in the first month', () => {
    const rows = [expense(1, '식비', '가', 100)]
    expect(habits(rows, undefined, 1)).toStrictEqual({ activeDays: 1, dailyAverage: 100 })
  })

  it('includes the cutoff day and excludes later days in both months', () => {
    const rows = [
      expense(1, '식비', '가', 100),
      expense(3, '식비', '가', 200),
      expense(4, '식비', '가', 9_000),
    ]
    const previous = [expense(3, '식비', '가', 50), expense(4, '쇼핑', '나', 99_000)]

    expect(habits(rows, previous, 3)).toEqual({
      frequent: { merchant: '가', count: 2, total: 300 },
      change: { category: '식비', delta: 250 },
      activeDays: 2,
      dailyAverage: 100,
    })
  })

  it('counts a day once and averages over non-spending days with rounding', () => {
    const rows = [expense(2, '식비', '가', 100), expense(2, '카페', '나', 100)]
    expect(habits(rows, undefined, 3)).toStrictEqual({ activeDays: 1, dailyAverage: 67 })
  })

  it('ranks merchants by count before total', () => {
    const rows = [
      expense(1, '식비', '가', 10),
      expense(2, '식비', '가', 10),
      expense(3, '쇼핑', '나', 9_000),
    ]
    expect(habits(rows, undefined, 3).frequent).toEqual({ merchant: '가', count: 2, total: 20 })
  })

  it('breaks merchant ties by total, then by name regardless of input order', () => {
    const pair = (merchant: string, amount: number) => [
      expense(1, '식비', merchant, amount),
      expense(2, '식비', merchant, amount),
    ]
    const byTotal = [...pair('가', 100), ...pair('나', 200)]
    const byName = [...pair('나', 100), ...pair('가', 100)]

    expect(habits(byTotal, undefined, 2).frequent?.merchant).toBe('나')
    expect(habits(byName, undefined, 2).frequent?.merchant).toBe('가')
    expect(habits([...byName].reverse(), undefined, 2).frequent?.merchant).toBe('가')
  })

  it('breaks change ties by category order', () => {
    const rows = [expense(1, '카페', '가', 100)]
    const previous = [expense(1, '쇼핑', '나', 100)]
    expect(habits(rows, previous, 1).change).toEqual({ category: '쇼핑', delta: -100 })
  })

  it('omits change when every category is unchanged', () => {
    const rows = [expense(1, '식비', '가', 100)]
    const previous = [expense(1, '식비', '나', 100)]
    expect(habits(rows, previous, 1)).not.toHaveProperty('change')
  })
})
