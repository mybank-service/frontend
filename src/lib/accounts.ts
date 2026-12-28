import { excludedGroups, isCardComplete, type BankSpending, type mergeBank } from './bankLink'
import type { MonthFlow } from './monthFlow'
import { shiftMonth } from './period'
import { samples, type Expense } from './spending'

export type Account = BankSpending['sources'][number]

/** 은행을 연결하지 않은 사람에게 보여 주는 가상 계좌와 월급 */
export const sampleAccounts: Account[] = [
  {
    id: 'sample-1',
    type: 'ACCOUNT',
    institution: '햇살은행',
    label: '생활비 통장',
    maskedNumber: '110-***-***001',
    coveredThrough: null,
    balance: 1_480_000,
  },
  {
    id: 'sample-2',
    type: 'ACCOUNT',
    institution: '바다은행',
    label: '저축 통장',
    maskedNumber: '220-***-***002',
    coveredThrough: null,
    balance: 3_200_000,
  },
]
export const sampleIncome = 2_800_000

/** 받은 잔액의 합. 하나도 받지 못했으면 null이고, missing은 합계에서 뺀 계좌 수다. */
export function balances(accounts: Account[]): { total: number | null; missing: number } {
  const known = accounts.flatMap(({ balance }) => (typeof balance === 'number' ? balance : []))
  return {
    total: known.length ? known.reduce((sum, balance) => sum + balance, 0) : null,
    missing: accounts.length - known.length,
  }
}

const accountsOf = ({ sources }: BankSpending) => sources.filter((s) => s.type === 'ACCOUNT')

/** 한 달 동안 들어온 돈. 연결된 계좌가 없으면 알 수 없다. */
export function monthIncome(bank: BankSpending, month: string): number | null {
  if (!accountsOf(bank).length) return null
  return excludedGroups(bank, month).find((group) => group.reason === 'INCOME')?.amount ?? 0
}

/** 끝난 달이면서 카드 내역이 말일까지 있는 가장 최근 달. 불러온 날이 든 달은 아직 끝나지 않았다. */
export function lastFullMonth(
  { from, to }: BankSpending,
  merged: Pick<ReturnType<typeof mergeBank>, 'covered' | 'unbilled'>,
): string | undefined {
  for (
    let month = shiftMonth(to.slice(0, 7), -1);
    month + '-01' >= from;
    month = shiftMonth(month, -1)
  )
    if (isCardComplete(merged, month)) return month
  return undefined
}

/** 저축 추천에 넘길 돈 흐름. 기준 달이 없거나 그 달의 수입을 모르면 넘기지 않는다. */
export function saveFlow({
  data,
  bank,
  merged,
}: {
  data: Record<string, Expense[]>
  bank?: BankSpending
  merged?: ReturnType<typeof mergeBank>
}): MonthFlow | undefined {
  const spend = (month: string) => (data[month] ?? []).reduce((sum, row) => sum + row.amount, 0)
  if (!bank || !merged) {
    if (data !== samples) return undefined
    // 샘플의 마지막 달은 27일까지만 있다.
    const month = Object.keys(samples).sort().at(-2)!
    const cash = balances(sampleAccounts).total
    return { month, income: sampleIncome, spend: spend(month), cash, sample: true }
  }
  const month = lastFullMonth(bank, merged)
  // 들어온 돈이 한 푼도 없으면 연결하지 않은 계좌로 받는 것일 수 있어 모르는 것으로 본다.
  const income = month && monthIncome(bank, month)
  if (!month || !income) return undefined
  const { total } = balances(accountsOf(bank))
  return {
    month,
    income,
    spend: spend(month),
    // 지금 쓸 수 있는 돈이라 마이너스면 0이다. 계산 API도 음수를 받지 않는다.
    cash: total === null ? null : Math.max(total, 0),
    sample: false,
  }
}

/** 홈에서 저축 추천으로 잇는 한 줄 */
export function savePrompt(flow?: MonthFlow): string {
  const link = '얼마를 모을 수 있는지 보기'
  if (!flow) return link
  const left = flow.income - flow.spend
  const amount =
    left >= 10_000
      ? Math.floor(left / 10_000).toLocaleString('ko-KR') + '만 원'
      : left.toLocaleString('ko-KR') + '원'
  return (
    (flow.sample ? '샘플 기준 ' : '') +
    Number(flow.month.slice(5)) +
    (left > 0 ? '월에 ' + amount + ' 남았어요. ' : '월에는 남은 돈이 없었어요. ') +
    link
  )
}
