import { shiftMonth } from './period'
import { rankCards, type Card, type Expense } from './spending'

/** 추천 계산 규칙. 바꾸면 기획서의 규칙과 확인용 값도 함께 고친다. */
export const MATCH_RULE = 'CARD_MATCH_V2'

export type MonthResult = { month: string; eligible: boolean; gross: number; net: number }
export type Candidate = {
  card: Card
  /** 월 순혜택(원). 실적을 못 채우면 할인 없이 연회비만 나간다. */
  net: number
  /** 평균 비교일 때 달마다의 결과 */
  history?: MonthResult[]
}

export const monthlyFee = (card: Card) => Math.ceil(card.annualFee / 12)

const total = (rows: Expense[]) => rows.reduce((sum, row) => sum + row.amount, 0)

/** 한 달 소비를 카드별로 계산한다. 실적을 채운 카드가 먼저 온다. */
export function monthCandidates(rows: Expense[], previousSpend: number): Candidate[] {
  return rankCards(rows, previousSpend).map(({ card, eligible, net }) => ({
    card,
    net: eligible ? net : -monthlyFee(card),
  }))
}

/**
 * last까지 최근 size개월을 그 카드로 썼다고 보고 월평균 순혜택을 구한다.
 * 달마다 직전 달 지출로 실적을 따지고, 직전 달 내역이 없으면 그 달 지출로 가정한다.
 * 내역이 있는 달이 두 달보다 적으면 평균을 내지 않는다.
 */
export function averageCandidates(
  data: Record<string, Expense[]>,
  last: string,
  size = 3,
): { months: string[]; assumed: string[]; items: Candidate[] } | undefined {
  const months = Array.from({ length: size }, (_, i) => shiftMonth(last, i + 1 - size)).filter(
    (month) => data[month]?.length,
  )
  if (months.length < 2) return undefined

  const histories = new Map<Card, MonthResult[]>()
  for (const month of months) {
    const previous = data[shiftMonth(month, -1)] ?? data[month]
    for (const { card, eligible, gross, net } of rankCards(data[month], total(previous))) {
      const history = histories.get(card) ?? []
      history.push({
        month,
        eligible,
        gross: eligible ? gross : 0,
        net: eligible ? net : -monthlyFee(card),
      })
      histories.set(card, history)
    }
  }
  const items = [...histories]
    .map(([card, history]) => ({
      card,
      history,
      net: Math.floor(history.reduce((sum, row) => sum + row.net, 0) / months.length),
    }))
    .sort((a, b) => b.net - a.net)

  return { months, assumed: months.filter((month) => !data[shiftMonth(month, -1)]), items }
}

/** 지금 쓰는 카드. 목록에 있는 카드의 id이거나, 직접 입력한 월 순혜택(원)이다. */
export type Current = string | number | undefined

export type Verdict =
  | { kind: 'switch'; best: Candidate; now?: number; gain: number }
  | { kind: 'keep'; best: Candidate; now: number }
  | { kind: 'none'; best: Candidate; now?: number }

/** 가장 이득인 카드와 지금 카드를 비교해 바꿀지, 그대로 쓸지 정한다. */
export function judge(items: Candidate[], current?: Current): Verdict {
  const best = items.reduce((top, item) => (item.net > top.net ? item : top))
  const now =
    typeof current === 'number' ? current : items.find((item) => item.card.id === current)?.net
  if (best.net <= 0 && (now ?? 0) <= 0) return { kind: 'none', best, now }
  if (now !== undefined && now >= best.net) return { kind: 'keep', best, now }
  return { kind: 'switch', best, now, gain: best.net - (now ?? 0) }
}
