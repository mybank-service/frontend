import { describe, expect, it } from 'vitest'
import {
  balances,
  lastFullMonth,
  monthIncome,
  saveFlow,
  savePrompt,
  type Account,
} from './accounts'
import { mergeBank, type BankItem, type BankSpending } from './bankLink'
import { samples } from './spending'

const source = (id: string, type: Account['type'], coveredThrough: string | null) => ({
  id,
  type,
  label: id,
  coveredThrough,
})
const account = (id: string, balance?: number | null): Account => ({
  ...source(id, 'ACCOUNT', '2026-12-27'),
  balance,
})
const card = (id: string, coveredThrough: string | null) => source(id, 'CARD', coveredThrough)
let sequence = 0
const item = (
  sourceId: string,
  date: string,
  amount: number,
  excludedReason: string | null = null,
  direction: 'IN' | 'OUT' = 'OUT',
): BankItem => ({
  id: String(++sequence),
  sourceId,
  date,
  time: '09:00:00',
  description: '가게',
  direction,
  amount,
  counted: !excludedReason,
  excludedReason,
})

/** 계약서 3절의 확인용 거래 */
const golden: BankSpending = {
  from: '2026-11-01',
  to: '2026-12-27',
  sources: [account('A', 1_776_600), account('B', 300_000), card('C', '2026-11-30')],
  items: [
    item('C', '2026-11-03', 152_900),
    item('A', '2026-11-25', 2_800_000, 'INCOME', 'IN'),
    item('C', '2026-11-28', 4_800),
    item('C', '2026-11-30', 25_700, 'CASH_ADVANCE'),
    item('A', '2026-12-01', 500_000),
    item('A', '2026-12-20', 300_000, 'OWN_TRANSFER'),
    item('B', '2026-12-20', 300_000, 'OWN_TRANSFER', 'IN'),
    item('A', '2026-12-22', 40_000),
  ],
}
const flowOf = (bank: BankSpending) => {
  const merged = mergeBank(bank)
  return saveFlow({ data: merged.data, bank, merged })
}
const month = (bank: BankSpending) => lastFullMonth(bank, mergeBank(bank))

describe('balances', () => {
  it('adds what was received, including a negative balance, and counts the rest', () => {
    expect(balances([account('A', 500_000), account('B', -120_000)])).toEqual({
      total: 380_000,
      missing: 0,
    })
    expect(balances([account('A', 0), account('B', null), account('C')])).toEqual({
      total: 0,
      missing: 2,
    })
  })
  it('has no total when an older server sends no balance', () => {
    expect(balances([account('A'), account('B')])).toEqual({ total: null, missing: 2 })
    expect(balances([])).toEqual({ total: null, missing: 0 })
  })
})

describe('month income', () => {
  it('leaves out transfers between own accounts', () => {
    expect(monthIncome(golden, '2026-11')).toBe(2_800_000)
    expect(monthIncome(golden, '2026-12')).toBe(0)
  })
  it('is unknown without an account', () => {
    expect(monthIncome({ ...golden, sources: [card('C', '2026-11-30')] }, '2026-11')).toBeNull()
  })
})

describe('last full month', () => {
  it('is a finished month whose card bills reach its last day', () => {
    expect(month(golden)).toBe('2026-11')
    const from = '2026-08-01'
    const sources = [account('A'), card('C', '2026-11-30'), card('D', '2026-10-31')]
    expect(month({ ...golden, from, sources })).toBe('2026-10')
  })
  it('never picks the month that is still running', () => {
    expect(month({ ...golden, sources: [account('A')] })).toBe('2026-11')
    const sources = [account('A'), card('C', '2026-12-31')]
    expect(month({ ...golden, to: '2026-12-31', sources })).toBe('2026-11')
  })
  it('crosses the year', () => {
    const sources = [account('A'), card('C', '2026-12-31')]
    expect(month({ ...golden, to: '2027-01-03', sources })).toBe('2026-12')
  })
  it('is missing when no loaded month is covered', () => {
    expect(month({ ...golden, sources: [account('A'), card('C', null)] })).toBeUndefined()
    expect(month({ ...golden, sources: [account('A'), card('C', '2026-11-29')] })).toBeUndefined()
  })
})

describe('flow for the savings screen', () => {
  it('hands over the full month and the sum of balances', () => {
    expect(flowOf(golden)).toEqual({
      month: '2026-11',
      income: 2_800_000,
      spend: 157_700,
      cash: 2_076_600,
      sample: false,
    })
  })
  it('keeps cash unknown without a balance', () => {
    const sources = [account('A'), account('B', null), card('C', '2026-11-30')]
    expect(flowOf({ ...golden, sources })?.cash).toBeNull()
  })
  it('has no money to use when the balances add up to a debt', () => {
    const sources = [account('A', -500_000), account('B', 200_000), card('C', '2026-11-30')]
    expect(flowOf({ ...golden, sources })?.cash).toBe(0)
  })
  it('is not handed over when the income is unknown', () => {
    const items = golden.items.filter((row) => row.excludedReason !== 'INCOME')
    expect(flowOf({ ...golden, items })).toBeUndefined()
    expect(flowOf({ ...golden, sources: [card('C', '2026-11-30')] })).toBeUndefined()
    expect(saveFlow({ data: { '2026-11': [] } })).toBeUndefined()
  })
  it('marks the sample', () => {
    const flow = saveFlow({ data: samples })!
    expect(flow).toMatchObject({ month: '2026-11', sample: true, cash: 4_680_000 })
    expect(flow.spend).toBe(samples['2026-11'].reduce((sum, row) => sum + row.amount, 0))
  })
})

describe('savings line', () => {
  const flow = { month: '2026-11', income: 2_800_000, spend: 1_900_000, cash: null, sample: false }
  it('says how much was left', () => {
    expect(savePrompt(flow)).toBe('11월에 90만 원 남았어요. 얼마를 모을 수 있는지 보기')
    expect(savePrompt({ ...flow, spend: 1_890_001 })).toContain('90만 원')
    expect(savePrompt({ ...flow, spend: 2_795_000 })).toContain('5,000원 남았어요')
    expect(savePrompt({ ...flow, sample: true })).toMatch(/^샘플 기준 11월/)
  })
  it('does not promise money that was not left', () => {
    expect(savePrompt({ ...flow, spend: 2_800_000 })).toContain('남은 돈이 없었어요')
    expect(savePrompt({ ...flow, spend: 3_000_000 })).not.toMatch(/\d원/)
    expect(savePrompt()).toBe('얼마를 모을 수 있는지 보기')
  })
})
