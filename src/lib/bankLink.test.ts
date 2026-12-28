import { describe, expect, it } from 'vitest'
import { ApiError } from './api'
import {
  bankErrorMessage,
  bankRange,
  bankReturn,
  cardCoverage,
  cardsAlreadyIn,
  excludedGroups,
  firstMonth,
  isCardComplete,
  isWebUrl,
  lastCoveredMonth,
  mergeBank,
  shownMonths,
  type BankItem,
  type BankSpending,
} from './bankLink'
import { averageCandidates, monthCandidates } from './recommend'
import { samples, type Expense } from './spending'

const total = (rows: Expense[]) => rows.reduce((sum, row) => sum + row.amount, 0)
let sequence = 0
function item(
  sourceId: string,
  date: string,
  description: string,
  amount: number,
  excludedReason: string | null = null,
  direction: 'IN' | 'OUT' = 'OUT',
): BankItem {
  const id = String(++sequence)
  const counted = !excludedReason
  return {
    id,
    sourceId,
    date,
    time: '09:00:00',
    description,
    direction,
    amount,
    counted,
    excludedReason,
  }
}
const account = (id: string) => ({
  id,
  label: id,
  type: 'ACCOUNT' as const,
  coveredThrough: '2026-12-27',
})
const card = (id: string, coveredThrough: string | null) => ({
  id,
  label: id,
  type: 'CARD' as const,
  coveredThrough,
})

/** 계약서 3절의 확인용 거래 */
const golden: BankSpending = {
  from: '2026-11-01',
  to: '2026-12-27',
  sources: [account('A'), account('B'), card('C', '2026-11-30')],
  items: [
    item('C', '2026-11-03', '우리동네마트', 52_400),
    item('C', '2026-11-14', '한빛주유소', 55_000),
    item('C', '2026-11-20', '온마켓', 45_500),
    item('A', '2026-11-25', '급여', 2_800_000, 'INCOME', 'IN'),
    item('C', '2026-11-28', '모퉁이커피', 4_800),
    item('C', '2026-11-30', '단기카드대출', 25_700, 'CASH_ADVANCE'),
    item('A', '2026-12-01', '월세', 500_000),
    item('A', '2026-12-14', '구름카드', 183_400, 'CARD_SETTLEMENT'),
    item('A', '2026-12-20', '저축이체', 300_000, 'OWN_TRANSFER'),
    item('B', '2026-12-20', '생활비통장', 300_000, 'OWN_TRANSFER', 'IN'),
    item('A', '2026-12-22', '친구모임', 40_000),
  ],
}
const added = (merchant: string, day: number, amount = 10_000): Expense => ({
  id: 'csv-' + merchant + day,
  day,
  category: '식비',
  merchant,
  amount,
})

describe('golden customer', () => {
  it('counts only the spending items', () => {
    const { data } = mergeBank(golden)
    expect(total(data['2026-11'])).toBe(157_700)
    expect(total(data['2026-12'])).toBe(540_000)
  })

  it('keeps account spending out of the card months', () => {
    const { data, cards, covered } = mergeBank(golden)
    expect(covered).toBe('2026-11-30')
    expect(total(cards['2026-11'])).toBe(157_700)
    expect(cards).not.toHaveProperty('2026-12')
    expect(data['2026-12'].every((row) => row.account)).toBe(true)
  })

  it('groups what was left out and adds only the outgoing side of a transfer', () => {
    const groups = (month: string) =>
      excludedGroups(golden, month).map((g) => [g.title, g.rows.length, g.amount])
    expect(groups('2026-11')).toEqual([
      ['단기카드대출', 1, 25_700],
      ['입금', 1, 2_800_000],
    ])
    expect(groups('2026-12')).toEqual([
      ['카드값 결제', 1, 183_400],
      ['내 계좌 간 이체', 2, 300_000],
    ])
  })
})

describe('card coverage', () => {
  it('uses the earliest date of several cards', () => {
    const sources = [account('A'), card('C', '2026-11-30'), card('D', '2026-10-31')]
    expect(cardCoverage({ ...golden, sources })).toBe('2026-10-31')
  })

  it('leaves out a card without a bill and names it', () => {
    const result = mergeBank({ ...golden, sources: [...golden.sources, card('새 카드', null)] })
    expect(result.covered).toBe('2026-11-30')
    expect(result.unbilled).toEqual(['새 카드'])
  })

  it('has no card months when no card has a bill yet', () => {
    const sources = [account('A'), account('B'), card('C', null)]
    const items = golden.items.filter((row) => row.sourceId !== 'C')
    const result = mergeBank({ ...golden, sources, items })
    expect(result.covered).toBeUndefined()
    expect(result.unbilled).toEqual(['C'])
    expect(result.cards).toEqual({})
  })

  it('counts a month only when it is covered to its last day', () => {
    expect(lastCoveredMonth('2026-11-30')).toBe('2026-11')
    expect(lastCoveredMonth('2026-11-29')).toBe('2026-10')
    expect(lastCoveredMonth('2028-02-29')).toBe('2028-02')
  })

  it('leaves a partly covered month out of the average', () => {
    const { cards, covered } = mergeBank({
      ...golden,
      from: '2026-08-01',
      sources: [card('C', '2026-11-15')],
      items: ['08', '09', '10', '11'].map((month) =>
        item('C', `2026-${month}-05`, '우리동네마트', 400_000),
      ),
    })
    expect(averageCandidates(cards, lastCoveredMonth(covered!))!.months).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
    ])
  })

  it('treats a covered month without card spending as zero, not as unknown', () => {
    const { data, cards } = mergeBank({ ...golden, from: '2026-10-01' })
    expect(data).not.toHaveProperty('2026-10')
    expect(cards['2026-10']).toEqual([])
  })

  it('has no card months without a card, even after adding spending', () => {
    const accountOnly = { ...golden, sources: [account('A'), account('B'), account('C')] }
    const {
      data,
      cards,
      covered,
      added: kept,
    } = mergeBank(accountOnly, {
      '2026-12': [added('동네 마트', 3)],
    })
    expect(covered).toBeUndefined()
    expect(kept).toBe(1)
    expect(data['2026-12']).toHaveLength(3)
    expect(cards).toEqual({})
  })
})

describe('adding spending to the bank items', () => {
  const extra = {
    '2026-11': [added('겹침', 1), added('겹침', 30)],
    '2026-12': [added('더함', 1), added('더함', 5)],
  }

  it('drops the days the card already covers and counts them', () => {
    const result = mergeBank(golden, extra)
    expect([result.added, result.dropped]).toEqual([2, 2])
    expect(total(result.data['2026-11'])).toBe(157_700)
    expect(total(result.data['2026-12'])).toBe(560_000)
    expect(total(result.cards['2026-12'])).toBe(20_000)
  })

  it('starts from the earliest of several cards', () => {
    const sources = [...golden.sources, card('D', '2026-10-31')]
    const result = mergeBank({ ...golden, sources }, extra)
    expect([result.added, result.dropped]).toEqual([4, 0])
  })
})

describe('cards that end on different days', () => {
  const bank: BankSpending = {
    from: '2026-08-01',
    to: '2026-12-27',
    sources: [account('A'), card('이른카드', '2026-10-31'), card('늦은카드', '2026-11-30')],
    items: [
      item('이른카드', '2026-10-05', '온마켓', 30_000),
      item('늦은카드', '2026-11-05', '온마켓', 10_000),
      item('늦은카드', '2026-11-06', '단기카드대출', 20_000, 'CASH_ADVANCE'),
      item('A', '2026-11-07', '친구모임', 10_000),
    ],
  }
  const merge = (...rows: Expense[]) => {
    const { added, dropped } = mergeBank(bank, { '2026-11': rows })
    return [added, dropped]
  }

  it('drops one added row for each bank card item with the same day and amount', () => {
    expect(merge(added('가', 5))).toEqual([0, 1])
    expect(merge(added('가', 5), added('나', 5))).toEqual([1, 1])
    expect(merge(added('대출', 6, 20_000))).toEqual([0, 1])
  })

  it('keeps rows that differ in day or amount, or match only an account item', () => {
    expect(merge(added('가', 4), added('나', 5, 10_001), added('다', 7))).toEqual([3, 0])
  })

  it('reports the latest month that took an added row', () => {
    const month = (rows: Record<string, Expense[]>) => mergeBank(bank, rows).addedMonth
    expect(month({ '2026-11': [added('가', 4)], '2026-10': [added('나', 4)] })).toBe('2026-11')
    expect(month({ '2026-11': [added('가', 5)] })).toBeUndefined()
  })

  it('does not pair a monthly total', () => {
    const items = [item('늦은카드', '2026-11-01', '온마켓', 10_000)]
    const manual = { ...added('식비 합계', 1), id: 'manual-0' }
    const result = mergeBank({ ...bank, items }, { '2026-11': [manual] })
    expect([result.added, result.dropped]).toEqual([1, 0])
  })

  it('names the cards already in the month of a manual total', () => {
    const merged = mergeBank(bank)
    expect(cardsAlreadyIn(merged, '2026-10')).toEqual([])
    expect(cardsAlreadyIn(merged, '2026-11')).toEqual(['늦은카드'])
    expect(cardsAlreadyIn(merged, '2026-12')).toEqual([])
    expect(cardsAlreadyIn(mergeBank(golden), '2026-12')).toEqual([])
  })
})

describe('months with unfinished card spending', () => {
  it('compares only months covered to the last day', () => {
    const merged = mergeBank(golden, { '2026-12': [added('더함', 3)] })
    expect(isCardComplete(merged, '2026-11')).toBe(true)
    expect(isCardComplete(merged, '2026-12')).toBe(false)
    expect(isCardComplete({ covered: '2026-11-29', unbilled: [] }, '2026-11')).toBe(false)
  })

  it('waits for a linked card without a bill, but not when there is no card', () => {
    expect(isCardComplete({ unbilled: ['새 카드'] }, '2026-11')).toBe(false)
    expect(isCardComplete({ unbilled: [] }, '2026-12')).toBe(true)
  })

  it('opens the latest covered month, or the latest month without one', () => {
    expect(firstMonth(mergeBank(golden))).toBe('2026-11')
    const sources = [account('A'), account('B'), account('C')]
    expect(firstMonth(mergeBank({ ...golden, sources }))).toBe('2026-12')
    const early = [account('A'), account('B'), card('C', '2026-09-30')]
    expect(firstMonth(mergeBank({ ...golden, sources: early }))).toBe('2026-12')
  })
})

describe('months to show', () => {
  it('keeps the months with spending', () => {
    const merged = mergeBank(golden)
    expect(shownMonths(golden, merged)).toBe(merged.data)
  })
  it('offers every loaded month, across a year end, when nothing was spent', () => {
    const quiet = { ...golden, to: '2027-01-05', items: [] }
    expect(shownMonths(quiet, mergeBank(quiet))).toEqual({
      '2026-11': [],
      '2026-12': [],
      '2027-01': [],
    })
  })
})

describe('categories', () => {
  it('sorts by the name and marks what it could not sort', () => {
    const { data } = mergeBank(golden)
    expect(data['2026-11'].map((row) => row.category)).toEqual(['식비', '교통', '쇼핑', '카페'])
    expect(data['2026-12'].map((row) => [row.category, !!row.unsorted])).toEqual([
      ['생활', false],
      ['기타', true],
    ])
  })

  it('applies a correction to every item with the same name', () => {
    const items = [
      item('A', '2026-11-10', '친구모임', 1_000),
      item('A', '2026-12-10', '친구모임', 2_000),
      item('A', '2026-12-11', '친구모임2', 3_000),
    ]
    const { data } = mergeBank({ ...golden, items }, {}, new Map([['친구모임', '식비']]))
    expect(data['2026-11'][0]).toMatchObject({ category: '식비' })
    expect(data['2026-11'][0]).not.toHaveProperty('unsorted')
    expect(data['2026-12'].map((row) => row.category)).toEqual(['식비', '기타'])
  })

  it('accepts names that match object properties', () => {
    const items = [item('A', '2026-12-10', '__proto__', 1_000)]
    expect(mergeBank({ ...golden, items }).data['2026-12'][0].category).toBe('기타')
  })
})

describe('other sources', () => {
  it('gives the bank cards the same result as the samples', () => {
    // 같은 내역을 카드 거래로 받으면 추천이 샘플과 1원도 다르지 않아야 한다.
    const items = Object.entries(samples).flatMap(([month, rows]) =>
      rows.map((row) =>
        item('C', month + '-' + String(row.day).padStart(2, '0'), row.merchant, row.amount),
      ),
    )
    const { cards } = mergeBank({
      from: '2026-09-01',
      to: '2026-12-31',
      sources: [card('C', '2026-12-31')],
      items,
    })
    const nets = (data: Record<string, Expense[]>) => [
      averageCandidates(data, '2026-11')!.items.map((i) => [i.card.id, i.net]),
      monthCandidates(data['2026-12'], total(data['2026-11'])).map((i) => [i.card.id, i.net]),
    ]
    expect(nets(cards)).toEqual(nets(samples))
  })
})

describe('request helpers', () => {
  it('asks for four finished months and this month', () => {
    expect(bankRange(new Date(2026, 11, 28))).toEqual({ from: '2026-08-01', to: '2026-12-28' })
    expect(bankRange(new Date(2027, 0, 1))).toEqual({ from: '2026-09-01', to: '2027-01-01' })
    for (let month = 0; month < 12; month++) {
      const { from, to } = bankRange(new Date(2027, month + 1, 0))
      expect((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1).toBeLessThanOrEqual(186)
    }
  })

  it('ignores unknown return values', () => {
    expect(bankReturn('connected')).toBe('connected')
    expect(bankReturn('login_required')).toBe('login_required')
    expect(bankReturn('constructor')).toBeUndefined()
    expect(bankReturn('')).toBeUndefined()
    expect(bankReturn(null)).toBeUndefined()
  })

  it('opens only web addresses', () => {
    expect(isWebUrl('http://127.0.0.1:9090/oauth')).toBe(true)
    expect(isWebUrl('https://bank.example/oauth')).toBe(true)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(isWebUrl('/oauth')).toBe(false)
  })

  it('explains each bank failure without the server text', () => {
    const message = (code: string, status: number) =>
      bankErrorMessage(new ApiError(code, '서버 문구', status))
    const messages = [
      message('BANK_PROVIDER_ERROR', 502),
      message('BANK_PROVIDER_TIMEOUT', 504),
      message('BANK_LINK_RECONNECT_REQUIRED', 409),
      message('BANK_LINK_DISABLED', 503),
      message('BANK_LINK_NOT_FOUND', 404),
      message('NETWORK_ERROR', 0),
      message('INTERNAL_ERROR', 500),
    ]
    expect(new Set(messages).size).toBe(messages.length)
    expect(messages.join()).not.toContain('서버 문구')
  })
})
