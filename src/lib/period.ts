import type { Expense } from './spending'

/** 집계 종료일. 진행 중인 달은 오늘과 마지막 지출일 중 늦은 날까지만 센다. */
export function periodDays(month: string, rows: Expense[], today = new Date()): number {
  const [year, number] = month.split('-').map(Number)
  if (today.getFullYear() !== year || today.getMonth() + 1 !== number) {
    return new Date(year, number, 0).getDate()
  }
  return rows.reduce((last, row) => Math.max(last, row.day), today.getDate())
}

/** YYYY-MM에서 by개월 떨어진 달 */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

/** 한 달의 날 수 */
export function monthLength(month: string): number {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number, 0)).getUTCDate()
}
