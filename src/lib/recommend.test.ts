import { describe, expect, it } from 'vitest'
import { averageCandidates, judge, monthCandidates, type Candidate } from './recommend'
import { cards, samples } from './spending'
import type { Category, Expense } from './spending'

const expense = (category: Category, amount: number): Expense => ({
  id: category + amount,
  day: 1,
  category,
  merchant: '테스트',
  amount,
})
const nets = (items: Candidate[]) => Object.fromEntries(items.map((i) => [i.card.id, i.net]))
const history = (items: Candidate[], id: string) =>
  items.find((i) => i.card.id === id)!.history!.map((row) => row.net)

describe('monthCandidates', () => {
  it('matches the single-month values in the product plan', () => {
    expect(nets(monthCandidates(samples['2026-12'], 1_577_100))).toEqual({
      mint: 26_624,
      peach: 18_158,
      blue: 17_365,
      black: 16_768,
    })
  })

  it('charges only the monthly fee below the spend minimum', () => {
    expect(nets(monthCandidates(samples['2026-12'], 0))).toEqual({
      mint: -1_250,
      peach: -834,
      blue: -1_000,
      black: -2_500,
    })
  })
})

describe('averageCandidates', () => {
  it('averages three months and floors the result', () => {
    const { months, assumed, items } = averageCandidates(samples, '2026-11')!
    expect(months).toEqual(['2026-09', '2026-10', '2026-11'])
    // 9월은 8월 내역이 없어 9월 지출로 실적을 가정한다.
    expect(assumed).toEqual(['2026-09'])
    expect(items.map((i) => i.card.id)).toEqual(['mint', 'blue', 'black', 'peach'])
    expect(history(items, 'mint')).toEqual([18_350, 21_650, 28_750])
    expect(history(items, 'blue')).toEqual([13_800, 24_000, 24_000])
    // (18,350 + 21,650 + 28,750) / 3 = 22,916.67
    expect(nets(items)).toEqual({ mint: 22_916, blue: 20_600, black: 18_408, peach: 17_579 })
  })

  it('counts a month below the minimum as a loss of the fee', () => {
    const data = {
      '2026-01': [expense('식비', 100_000)],
      '2026-02': [expense('식비', 400_000)],
      '2026-03': [expense('식비', 400_000)],
    }
    const { items } = averageCandidates(data, '2026-03')!
    // 1월(가정 실적 10만)과 2월(1월 지출 10만)은 미달, 3월만 16,000 - 1,250
    expect(history(items, 'mint')).toEqual([-1_250, -1_250, 14_750])
    expect(items.find((i) => i.card.id === 'mint')!.net).toBe(4_083)
  })

  it('does not let one large month decide the ranking', () => {
    const usual = [expense('식비', 500_000), expense('카페', 100_000)]
    const data = {
      '2026-01': usual,
      '2026-02': usual,
      '2026-03': [expense('쇼핑', 900_000), expense('식비', 300_000)],
    }
    expect(monthCandidates(data['2026-03'], 600_000)[0].card.id).toBe('blue')
    expect(averageCandidates(data, '2026-03')!.items[0].card.id).toBe('mint')
  })

  it('skips missing months and needs at least two', () => {
    const rows = [expense('식비', 400_000)]
    const gap = averageCandidates({ '2026-01': rows, '2026-03': rows }, '2026-03')!
    expect(gap.months).toEqual(['2026-01', '2026-03'])
    expect(gap.assumed).toEqual(['2026-01', '2026-03'])
    expect(averageCandidates({ '2026-03': rows }, '2026-03')).toBeUndefined()
    expect(averageCandidates({ '2025-11': rows, '2026-03': rows }, '2026-03')).toBeUndefined()
  })
})

describe('judge', () => {
  const list = (...values: number[]): Candidate[] =>
    values.map((net, i) => ({ card: cards[i], net }))

  it('recommends the best card and the full benefit without a current card', () => {
    expect(judge(list(5_000, 9_000))).toMatchObject({ kind: 'switch', gain: 9_000 })
  })

  it('reports only the difference from the current card', () => {
    const verdict = judge(list(5_000, 9_000), cards[0].id)
    expect(verdict).toMatchObject({ kind: 'switch', now: 5_000, gain: 4_000 })
    expect(verdict.best.card).toBe(cards[1])
    expect(judge(list(5_000, 9_000), 8_000)).toMatchObject({ kind: 'switch', gain: 1_000 })
  })

  it('keeps the current card when nothing beats it, including ties', () => {
    expect(judge(list(5_000, 9_000), cards[1].id).kind).toBe('keep')
    expect(judge(list(5_000, 9_000), 9_000).kind).toBe('keep')
    expect(judge(list(-1_000, -500), 3_000).kind).toBe('keep')
  })

  it('recommends nothing when no card earns more than its fee', () => {
    expect(judge(list(-1_000, 0)).kind).toBe('none')
    expect(judge(list(-1_000, -500), cards[0].id).kind).toBe('none')
  })

  it('counts the fee saved when leaving a card that earns nothing', () => {
    expect(judge(list(-1_000, 4_000), cards[0].id)).toMatchObject({ kind: 'switch', gain: 5_000 })
  })
})
