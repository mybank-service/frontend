/** 저축 추천에 넘기는 한 달의 돈 흐름 */
export type MonthFlow = {
  /** yyyy-MM */
  month: string
  income: number
  spend: number
  /** 계좌 잔액의 합. 모르면 null */
  cash: number | null
  sample: boolean
}
