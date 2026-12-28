import { describe, expect, it } from 'vitest'
import { mergeBank, type BankSpending } from './bankLink'
import { cardProgress, merchantGroups, verdictChange } from './merchantSort'
import type { Verdict } from './recommend'
import { cards, type Category } from './spending'

type Row = [source: 'C' | 'A', date: string, name: string, amount: number]
const bank = (rows: Row[]): BankSpending => ({
  from: '2026-08-01',
  to: '2026-12-28',
  sources: [
    { id: 'A', type: 'ACCOUNT', label: '통장', coveredThrough: '2026-12-28' },
    { id: 'C', type: 'CARD', label: '구름카드', coveredThrough: '2026-11-30' },
  ],
  items: rows.map(([sourceId, date, description, amount], i) => ({
    id: String(i),
    sourceId,
    date,
    time: '09:00:00',
    description,
    direction: 'OUT',
    amount,
    counted: true,
    excludedReason: null,
  })),
})
const spending = bank([
  ['C', '2026-11-03', '우리동네**', 30_000],
  ['C', '2026-10-05', '우리동네**', 20_000],
  ['C', '2026-11-08', '온**', 40_000],
  ['C', '2026-11-09', '모퉁이커피', 10_000],
  ['A', '2026-12-22', '친구모임', 60_000],
  ['A', '2026-12-23', '온**', 5_000],
])
const sort = (picked: [string, Category][] = [], source = spending) => {
  const fixes = new Map(picked)
  const { data } = mergeBank(source, undefined, fixes)
  return { groups: merchantGroups(data, fixes), progress: cardProgress(data) }
}
const names = (picked?: [string, Category][]) => sort(picked).groups.map((g) => g.merchant)

describe('merchantGroups', () => {
  it('groups every month by name, largest first, and leaves out sorted shops', () => {
    expect(sort().groups.map((g) => [g.merchant, g.items.length, g.total])).toEqual([
      ['친구모임', 1, 60_000],
      ['우리동네**', 2, 50_000],
      ['온**', 2, 45_000],
    ])
  })

  it('lists dates in order and tells card from account', () => {
    const [friend, town, market] = sort().groups
    expect(town.items.map((i) => i.date)).toEqual(['2026-10-05', '2026-11-03'])
    expect([friend.card, friend.account]).toEqual([false, true])
    expect([town.card, town.account]).toEqual([true, false])
    expect([market.card, market.account]).toEqual([true, true])
  })

  it('moves a picked shop behind the rest, including a confirmed 기타', () => {
    expect(names([['친구모임', '기타']])).toEqual(['우리동네**', '온**', '친구모임'])
    expect(sort([['친구모임', '기타']]).groups.at(-1)?.category).toBe('기타')
  })

  it('returns to the first state when a pick is taken back', () => {
    const fixes = new Map<string, Category>([['온**', '쇼핑']])
    fixes.delete('온**')
    expect(sort([...fixes])).toEqual(sort())
  })

  it('leaves rows the user added out of a picked shop', () => {
    const fixes = new Map<string, Category>([['온**', '쇼핑']])
    const row = { id: 'csv-1', day: 5, category: '식비' as const, merchant: '온**', amount: 7_000 }
    const { data } = mergeBank(spending, { '2026-12': [row] }, fixes)
    expect(data['2026-12']).toContain(row)
    expect(merchantGroups(data, fixes).find((g) => g.merchant === '온**')?.total).toBe(45_000)
  })

  it('keeps every row of a long history', () => {
    const rows = Array.from({ length: 900 }, (_, i): Row => [
      'C',
      '2026-11-' + String((i % 30) + 1).padStart(2, '0'),
      `별${i % 300}**`,
      i,
    ])
    const { groups } = sort([], bank(rows))
    expect(groups).toHaveLength(300)
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(900)
    expect(groups.every((g, i) => !i || groups[i - 1].total >= g.total)).toBe(true)
  })
})

describe('cardProgress', () => {
  it('counts only card spending, and a confirmed 기타 as done', () => {
    expect(sort().progress).toEqual({ total: 100_000, percent: 10 })
    expect(sort([['친구모임', '생활']]).progress.percent).toBe(10)
    expect(sort([['우리동네**', '기타']]).progress.percent).toBe(60)
    expect(
      sort([
        ['우리동네**', '기타'],
        ['온**', '쇼핑'],
      ]).progress.percent,
    ).toBe(100)
  })

  it('does not round up to 100 before the end', () => {
    const rows: Row[] = [
      ['C', '2026-11-01', '모퉁이커피', 999_000],
      ['C', '2026-11-02', '온**', 1_000],
    ]
    expect(sort([], bank(rows)).progress.percent).toBe(99)
  })

  it('has no card total when only accounts are linked', () => {
    expect(sort([], bank([['A', '2026-12-01', '친구모임', 1_000]])).progress.total).toBe(0)
  })
})

describe('verdictChange', () => {
  const card = cards.find((c) => c.id === 'blue')!
  const none: Verdict = { kind: 'none', best: { card, net: -834 } }
  const change = (net: number, now?: number): Verdict => ({
    kind: 'switch',
    best: { card, net },
    now,
    gain: net - (now ?? 0),
  })

  it('tells what changed', () => {
    expect(verdictChange(none, change(3_243))).toBe(
      `추천 없음에서 ${card.name}, 월 3,243원 절약으로 바뀌었어요.`,
    )
    expect(
      verdictChange({ kind: 'keep', best: { card, net: 500 }, now: 1_000 }, change(3_000, 1_000)),
    ).toBe(
      `지금 쓰는 카드 유지, 월 1,000원 혜택에서 ${card.name}, 월 2,000원 더 이득으로 바뀌었어요.`,
    )
  })

  it('says so when nothing changed', () => {
    expect(verdictChange(none, none)).toBe('카드 추천은 달라지지 않았어요. 그대로 추천 없음이에요.')
  })
})
