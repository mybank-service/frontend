import { describe, expect, it } from 'vitest'
import { cards, categories, rankCards, samples, summarize } from './spending'
import type { Category, Expense } from './spending'

const expense = (day: number, category: Category, amount: number): Expense => ({
  id: `${day}-${category}-${amount}`,
  day,
  category,
  merchant: '테스트',
  amount,
})

const ranking = (rows: Expense[], previousSpend: number) =>
  rankCards(rows, previousSpend).map(({ card, net }) => [card.id, net])

describe('samples', () => {
  it.each([
    ['2026-09', 47, 30, 1_052_900],
    ['2026-10', 48, 31, 1_551_900],
    ['2026-11', 59, 30, 1_577_100],
    ['2026-12', 55, 27, 1_284_600],
  ])('%s has fixed rows and total', (month, count, lastDay, total) => {
    const rows = samples[month]
    expect(rows).toHaveLength(count)
    expect(new Set(rows.map((row) => row.id)).size).toBe(count)
    expect(rows.map((row) => row.day)).toEqual(rows.map((row) => row.day).sort((a, b) => a - b))
    expect(rows[0].day).toBe(1)
    expect(rows[rows.length - 1].day).toBe(lastDay)
    expect(summarize(rows, lastDay).total).toBe(total)
  })

  it('makes November and December cross twice before November ends 15% higher', () => {
    const november = summarize(samples['2026-11'], 27).cumulative
    const december = summarize(samples['2026-12'], 27).cumulative
    const at = (day: number) => [november[day - 1], december[day - 1]]

    expect(at(2)).toEqual([77_300, 67_000])
    expect(at(3)).toEqual([86_800, 161_200])
    expect(at(10)).toEqual([317_400, 536_100])
    expect(at(20)).toEqual([944_600, 984_900])
    expect(at(21)).toEqual([1_048_600, 1_013_000])
    expect(at(27)).toEqual([1_477_300, 1_284_600])
    expect(november[26] / december[26]).toBeCloseTo(1.15, 3)
  })
})

describe('summarize', () => {
  it('returns the December breakdown in descending order', () => {
    expect(summarize(samples['2026-12'], 27).breakdown).toEqual([
      { category: '식비', amount: 436_800 },
      { category: '쇼핑', amount: 298_000 },
      { category: '교통', amount: 186_400 },
      { category: '카페', amount: 148_600 },
      { category: '생활', amount: 128_900 },
      { category: '기타', amount: 85_900 },
    ])
  })

  it('includes the cutoff day and excludes later days', () => {
    const rows = [expense(3, '식비', 300), expense(1, '카페', 100), expense(4, '쇼핑', 900)]
    const result = summarize(rows, 3)
    expect(result.total).toBe(400)
    expect(result.cumulative).toEqual([100, 100, 400])
    expect(result.breakdown.find(({ category }) => category === '쇼핑')?.amount).toBe(0)
  })

  it('keeps every category and the requested length without spending', () => {
    expect(summarize([], 2)).toEqual({
      total: 0,
      cumulative: [0, 0],
      breakdown: categories.map((category) => ({ category, amount: 0 })),
    })
    expect(summarize([expense(1, '식비', 100)], 0).cumulative).toEqual([])
  })
})

describe('rankCards', () => {
  it('has four cards and ranks mint first for December', () => {
    expect(cards.map((card) => card.id)).toEqual(['mint', 'blue', 'peach', 'black'])

    const ranked = rankCards(samples['2026-12'], 1_577_100)
    expect(ranked.map(({ card, gross, net }) => [card.id, gross, net])).toEqual([
      ['mint', 27_874, 26_624],
      ['peach', 18_992, 18_158],
      ['blue', 18_365, 17_365],
      ['black', 19_268, 16_768],
    ])
    expect(ranked[0].benefits).toEqual({ 식비: 17_472, 카페: 10_402 })
  })

  it('changes the ranking with the spending mix', () => {
    expect(ranking(samples['2026-09'], 1_000_000)).toEqual([
      ['peach', 19_166],
      ['mint', 18_350],
      ['blue', 13_800],
      ['black', 13_293],
    ])
    expect(ranking(samples['2026-10'], 1_000_000)).toEqual([
      ['blue', 24_000],
      ['mint', 21_650],
      ['black', 20_778],
      ['peach', 15_956],
    ])
  })

  it.each([
    ['식비', 'mint'],
    ['쇼핑', 'blue'],
    ['교통', 'peach'],
    ['카페', 'mint'],
    ['생활', 'blue'],
  ] as const)('picks the specialist for %s only spending', (category, id) => {
    const rows = samples['2026-12'].filter((row) => row.category === category)
    expect(rankCards(rows, 1_000_000)[0].card.id).toBe(id)
  })

  it('treats the previous spend minimum as inclusive', () => {
    const eligibleIds = (previousSpend: number) =>
      rankCards([], previousSpend)
        .filter(({ eligible }) => eligible)
        .map(({ card }) => card.id)
        .sort()

    expect(eligibleIds(199_999)).toEqual([])
    expect(eligibleIds(200_000)).toEqual(['peach'])
    expect(eligibleIds(299_999)).toEqual(['peach'])
    expect(eligibleIds(300_000)).toEqual(['blue', 'mint', 'peach'])
    expect(eligibleIds(499_999)).toEqual(['blue', 'mint', 'peach'])
    expect(eligibleIds(500_000)).toEqual(['black', 'blue', 'mint', 'peach'])
  })

  it('puts eligible cards before ineligible cards with a higher net', () => {
    expect(ranking(samples['2026-12'], 200_000)).toEqual([
      ['peach', 18_158],
      ['mint', 26_624],
      ['blue', 17_365],
      ['black', 16_768],
    ])
  })

  it('floors each category total, not each expense', () => {
    const rows = [expense(1, '식비', 24), expense(2, '식비', 24), expense(3, '카페', 14)]
    const mint = rankCards(rows, 300_000).find(({ card }) => card.id === 'mint')
    expect(mint?.benefits).toEqual({ 식비: 1, 카페: 0 })
    expect(mint?.gross).toBe(1)
  })

  it('caps the gross benefit and rounds the monthly fee up', () => {
    const peachFor = (amount: number) =>
      rankCards([expense(1, '교통', amount)], 200_000).find(({ card }) => card.id === 'peach')

    expect(peachFor(285_700)).toMatchObject({ gross: 19_999, net: 19_165 })
    expect(peachFor(1_000_000)).toMatchObject({
      gross: 20_000,
      net: 19_166,
      benefits: { 교통: 70_000, 카페: 0 },
    })
    expect(peachFor(0)).toMatchObject({ gross: 0, net: -834 })
  })
})
