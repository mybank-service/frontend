import { categories, summarize } from './spending'
import type { Category, Expense } from './spending'

export type Habits = {
  /** 가장 자주 이용한 가맹점(2회 이상일 때만) */
  frequent?: { merchant: string; count: number; total: number }
  /** 전월 같은 기간보다 가장 크게 변한 카테고리. 양수면 증가 */
  change?: { category: Category; delta: number }
  /** 지출이 있었던 날 수 */
  activeDays: number
  /** 무지출일을 포함한 하루 평균(원) */
  dailyAverage: number
}

function findFrequent(rows: Expense[]): Habits['frequent'] {
  const merchants = new Map<string, { merchant: string; count: number; total: number }>()
  for (const { merchant, amount } of rows) {
    const entry = merchants.get(merchant) ?? { merchant, count: 0, total: 0 }
    entry.count += 1
    entry.total += amount
    merchants.set(merchant, entry)
  }
  // 횟수, 금액이 모두 같으면 이름의 코드 순서로 정해 입력 순서와 무관하게 한다.
  const [top] = [...merchants.values()].sort(
    (a, b) => b.count - a.count || b.total - a.total || (a.merchant < b.merchant ? -1 : 1),
  )
  return top && top.count >= 2 ? top : undefined
}

function findChange(rows: Expense[], previous: Expense[], days: number): Habits['change'] {
  const amounts = (source: Expense[]) =>
    new Map(summarize(source, days).breakdown.map((row) => [row.category, row.amount]))
  const current = amounts(rows)
  const before = amounts(previous)
  // 변화 폭이 같으면 categories 순서가 앞선 쪽을 고른다.
  const [top] = categories
    .map((category) => ({
      category,
      delta: (current.get(category) ?? 0) - (before.get(category) ?? 0),
    }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
  return top.delta === 0 ? undefined : top
}

/** 두 달 모두 1일부터 days일까지(당일 포함)의 내역으로 소비 습관을 분석한다. */
export function habits(rows: Expense[], previous: Expense[] | undefined, days: number): Habits {
  const included = rows.filter((row) => row.day >= 1 && row.day <= days)
  const frequent = findFrequent(included)
  const change = previous && findChange(rows, previous, days)

  return {
    ...(frequent && { frequent }),
    ...(change && { change }),
    activeDays: new Set(included.map((row) => row.day)).size,
    dailyAverage: days > 0 ? Math.round(summarize(rows, days).total / days) : 0,
  }
}
