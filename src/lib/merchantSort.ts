import type { Verdict } from './recommend'
import type { Category, Expense } from './spending'

export type MerchantGroup = {
  merchant: string
  /** 사용자가 고른 분류. 아직 고르지 않았으면 없다. */
  category?: Category
  total: number
  card: boolean
  account: boolean
  /** 날짜 순서 */
  items: { id: string; date: string; amount: number }[]
}

/**
 * 분류하지 못했거나 사용자가 분류를 고른 은행 내역을 가게 이름별로 묶는다.
 * 아직 고르지 않은 가게가 먼저 오고, 그 안에서는 금액이 큰 순서다.
 */
export function merchantGroups(
  data: Record<string, Expense[]>,
  fixes: ReadonlyMap<string, Category>,
): MerchantGroup[] {
  const groups = new Map<string, MerchantGroup>()
  for (const [month, rows] of Object.entries(data)) {
    for (const { id, merchant, day, amount, account, unsorted } of rows) {
      const category = fixes.get(merchant)
      // 직접 더한 내역은 이미 분류가 있고, 가게 이름으로 고쳐지지 않는다.
      if (!unsorted && !(category && id.startsWith('bank-'))) continue
      let group = groups.get(merchant)
      if (!group) {
        group = { merchant, category, total: 0, card: false, account: false, items: [] }
        groups.set(merchant, group)
      }
      group.total += amount
      if (account) group.account = true
      else group.card = true
      group.items.push({ id, date: month + '-' + String(day).padStart(2, '0'), amount })
    }
  }
  for (const { items } of groups.values()) items.sort((a, b) => a.date.localeCompare(b.date))
  return [...groups.values()].sort(
    (a, b) =>
      Number(!!a.category) - Number(!!b.category) ||
      b.total - a.total ||
      a.merchant.localeCompare(b.merchant),
  )
}

/** 카드 지출 중 분류가 끝난 금액의 비율. 다 끝나기 전에는 100이 되지 않게 내린다. */
export function cardProgress(data: Record<string, Expense[]>): { total: number; percent: number } {
  let total = 0
  let sorted = 0
  for (const { amount, account, unsorted } of Object.values(data).flat()) {
    if (account) continue
    total += amount
    if (!unsorted) sorted += amount
  }
  return { total, percent: total ? Math.floor((sorted / total) * 100) : 100 }
}

const won = (amount: number) => amount.toLocaleString('ko-KR') + '원'

function describe(verdict: Verdict): string {
  if (verdict.kind === 'none') return '추천 없음'
  if (verdict.kind === 'keep') return '지금 쓰는 카드 유지, 월 ' + won(verdict.now) + ' 혜택'
  return (
    verdict.best.card.name +
    ', 월 ' +
    won(verdict.gain) +
    (verdict.now === undefined ? ' 절약' : ' 더 이득')
  )
}

/** 분류하기 전과 뒤의 카드 추천을 한 줄로 비교한다. */
export function verdictChange(before: Verdict, after: Verdict): string {
  const [from, to] = [describe(before), describe(after)]
  return from === to
    ? '카드 추천은 달라지지 않았어요. 그대로 ' + to + '이에요.'
    : from + '에서 ' + to + '으로 바뀌었어요.'
}
