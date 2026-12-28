import { ApiError } from './api'
import { categorize } from './merchant'
import { monthLength, shiftMonth } from './period'
import type { Category, Expense } from './spending'

type Months = Record<string, Expense[]>

export type BankLink = {
  id: string
  status: 'ACTIVE' | 'RECONNECT_REQUIRED'
  connectedAt: string
}
export type BankItem = {
  id: string
  sourceId: string
  date: string
  time: string
  description: string
  direction: 'IN' | 'OUT'
  amount: number
  counted: boolean
  excludedReason: string | null
}
export type BankSpending = {
  from: string
  to: string
  /** 읽은 청구서가 없는 카드는 coveredThrough가 null이다. */
  sources: {
    id: string
    type: 'ACCOUNT' | 'CARD'
    label: string
    coveredThrough: string | null
  }[]
  items: BankItem[]
}

/** 불러오는 범위. 끝난 달 4개와 이번 달이다. */
export function bankRange(today = new Date()): { from: string; to: string } {
  const month = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0')
  return {
    from: shiftMonth(month, -4) + '-01',
    to: month + '-' + String(today.getDate()).padStart(2, '0'),
  }
}

/** 카드 내역이 모두 들어 있는 마지막 날짜. 카드가 여러 장이면 가장 이른 날짜이고, 청구 내역이 없는 카드는 뺀다. */
export function cardCoverage({ sources }: BankSpending): string | undefined {
  return sources
    .flatMap((source) => (source.type === 'CARD' && source.coveredThrough) || [])
    .sort()[0]
}

/** 카드 내역이 말일까지 있는 마지막 달 */
export function lastCoveredMonth(covered: string): string {
  const month = covered.slice(0, 7)
  return Number(covered.slice(8)) === monthLength(month) ? month : shiftMonth(month, -1)
}

/**
 * 은행 내역에 직접 더한 내역(CSV, 직접 입력)을 합친다.
 * 직접 더한 내역은 카드로 쓴 것으로 보고, 은행의 카드 내역과 겹치는 날짜는 뺀다.
 */
export function mergeBank(
  bank: BankSpending,
  added: Months = {},
  fixes: ReadonlyMap<string, Category> = new Map(),
): {
  /** 지출이 있는 달만 */
  data: Months
  /** 카드로 쓴 돈만. 카드 내역이 있는 기간의 달은 비어 있어도 들어 있다. */
  cards: Months
  covered?: string
  /** 아직 청구 내역이 없는 카드 이름 */
  unbilled: string[]
  added: number
  dropped: number
} {
  const covered = cardCoverage(bank)
  const cardSources = bank.sources.filter((source) => source.type === 'CARD')
  const cardIds = new Set(cardSources.map((source) => source.id))
  const unbilled = cardSources.filter((s) => !s.coveredThrough).map((s) => s.label)
  const data: Months = {}
  for (const item of bank.items) {
    if (!item.counted) continue
    const fixed = fixes.get(item.description)
    const category = fixed ?? categorize(item.description)
    ;(data[item.date.slice(0, 7)] ??= []).push({
      id: 'bank-' + item.id,
      day: Number(item.date.slice(8)),
      category: category ?? '기타',
      merchant: item.description,
      amount: item.amount,
      ...(!cardIds.has(item.sourceId) && { account: true }),
      ...(!category && { unsorted: true }),
    })
  }

  let kept = 0
  let dropped = 0
  for (const [month, rows] of Object.entries(added)) {
    for (const row of rows) {
      if (covered && month + '-' + String(row.day).padStart(2, '0') <= covered) {
        dropped += 1
        continue
      }
      kept += 1
      ;(data[month] ??= []).push(row)
    }
  }

  const cards: Months = {}
  if (covered) {
    const last = covered.slice(0, 7)
    for (let month = bank.from.slice(0, 7); month <= last; month = shiftMonth(month, 1))
      cards[month] = []
    for (const [month, rows] of Object.entries(data)) {
      const used = rows.filter((row) => !row.account)
      if (used.length) cards[month] = used
    }
  }
  return { data, cards, covered, unbilled, added: kept, dropped }
}

const reasons: Record<string, { title: string; note: string }> = {
  CARD_SETTLEMENT: { title: '카드값 결제', note: '카드로 쓴 날에 이미 셌어요.' },
  OWN_TRANSFER: { title: '내 계좌 간 이체', note: '내 계좌끼리 옮긴 돈이라 출금만 더했어요.' },
  CASH_ADVANCE: { title: '단기카드대출', note: '빌린 돈이라 지출이 아니에요.' },
  INCOME: { title: '입금', note: '들어온 돈이에요.' },
}

/** 한 달 동안 지출에서 뺀 내역을 이유별로 묶는다. 내 계좌 간 이체는 출금만 더한다. */
export function excludedGroups({ items }: BankSpending, month: string) {
  const excluded = items.filter((item) => !item.counted && item.date.startsWith(month))
  return [...new Set([...Object.keys(reasons), ...excluded.map((i) => i.excludedReason ?? '')])]
    .map((reason) => {
      const rows = excluded.filter((item) => (item.excludedReason ?? '') === reason)
      const summed = rows.filter((item) => reason !== 'OWN_TRANSFER' || item.direction === 'OUT')
      return {
        reason,
        ...(reasons[reason] ?? { title: '그 밖의 내역', note: '지출로 세지 않았어요.' }),
        rows,
        amount: summed.reduce((sum, item) => sum + item.amount, 0),
      }
    })
    .filter((group) => group.rows.length > 0)
}

const returns = {
  connected: '',
  denied: '동의하지 않아 연결하지 않았어요.',
  expired: '연결 시간이 지났어요. 다시 연결해 주세요.',
  failed: '은행에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',
  login_required: '로그인이 풀려 연결하지 못했어요. 로그인한 뒤 다시 연결해 주세요.',
}
export type BankReturn = keyof typeof returns

/** 은행에서 돌아온 주소의 bankLink 값. 모르는 값은 무시한다. */
export function bankReturn(value: string | null): BankReturn | undefined {
  return value !== null && Object.hasOwn(returns, value) ? (value as BankReturn) : undefined
}
export const returnMessage = (value: BankReturn) => returns[value]

/** 동의 화면 주소는 웹 주소일 때만 연다. */
export function isWebUrl(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

export const isBankDisabled = (cause: unknown) =>
  cause instanceof ApiError && cause.code === 'BANK_LINK_DISABLED'
export const isLinkMissing = (cause: unknown) =>
  cause instanceof ApiError && cause.code === 'BANK_LINK_NOT_FOUND'
export const needsReconnect = (cause: unknown) =>
  cause instanceof ApiError && cause.code === 'BANK_LINK_RECONNECT_REQUIRED'

export function bankErrorMessage(cause: unknown): string {
  if (!(cause instanceof ApiError)) return '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
  if (needsReconnect(cause)) return '은행 동의가 끝났어요. 다시 연결해 주세요.'
  if (isBankDisabled(cause)) return '지금은 은행 연결을 쓸 수 없어요.'
  if (cause.code === 'NETWORK_ERROR')
    return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'
  if (cause.status === 504) return '은행 응답이 늦어 멈췄어요. 잠시 후 다시 시도해 주세요.'
  if (cause.status === 502)
    return '은행에서 내역을 모두 받지 못해 멈췄어요. 잠시 후 다시 시도해 주세요.'
  if (isLinkMissing(cause)) return '연결을 찾지 못했어요. 다시 연결해 주세요.'
  return '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
