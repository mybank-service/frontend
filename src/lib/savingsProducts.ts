import { request } from './api'
import { brand } from './brand'
import type { EarlyTerminationRule } from './learning'

/** Contract: docs/api/bank-products.md 3장. Rates are annual percent strings such as `"3.100"`. */
export type SavingsCategory = 'PARKING' | 'DEPOSIT' | 'SAVINGS'
export type SavingsPayment = 'ANYTIME' | 'LUMP' | 'FIXED' | 'FLEXIBLE'
export type PreferentialCode =
  | 'SALARY_TRANSFER'
  | 'CARD_SPEND'
  | 'AUTO_TRANSFER'
  | 'FIRST_DEAL'
  | 'FULL_PAYMENT'
  | 'YOUTH'
  | 'HOUSING_ACCOUNT'

export interface SavingsTerm {
  /** null for the parking account, which has no maturity. */
  months: number | null
  baseRate: string
  /** Base rate plus every preferential rate. */
  maxRate: string
  /** Product code to open in the simulation, or null when it is not offered there. */
  simulationCode: string | null
}
export interface SavingsProduct {
  code: string
  category: SavingsCategory
  name: string
  payment: SavingsPayment
  terms: SavingsTerm[]
  preferentials: Array<{ code: PreferentialCode; rate: string }>
  /** null when the product has no amount limit. */
  amount: { basis: 'TOTAL' | 'MONTHLY'; min: number; max: number; unit: number } | null
  /** Ages that may join, both ends included; null when anyone may. */
  age: { min: number; max: number } | null
}
interface SavingsCatalogInfo {
  catalogVersion: string
  simulated: boolean
  checkedOn: string
  earlyTermination: EarlyTerminationRule[]
}
export interface SavingsProductList extends SavingsCatalogInfo {
  items: SavingsProduct[]
}
export interface SavingsProductDetail extends SavingsCatalogInfo {
  item: SavingsProduct
}

export const fetchSavingsProducts = (category?: SavingsCategory, signal?: AbortSignal) =>
  request<SavingsProductList>(`/savings-products${category ? `?category=${category}` : ''}`, {
    signal,
  })
/** An unknown code rejects with a 404 `PRODUCT_NOT_FOUND` ApiError. */
export const fetchSavingsProduct = (code: string, signal?: AbortSignal) =>
  request<SavingsProductDetail>(`/savings-products/${encodeURIComponent(code)}`, { signal })

export const preferentialInfo: Record<PreferentialCode, { name: string; description: string }> = {
  SALARY_TRANSFER: { name: '급여이체', description: '급여를 매달 50만 원 이상 받아요.' },
  CARD_SPEND: { name: '카드 실적', description: '카드를 매달 30만 원 이상 써요.' },
  AUTO_TRANSFER: { name: '자동이체', description: '자동이체로 납입해요.' },
  FIRST_DEAL: { name: '첫 거래', description: `${brand.name}과 처음 거래해요.` },
  FULL_PAYMENT: { name: '빠짐없이 납입', description: '한 번도 빠지지 않고 납입해요.' },
  YOUTH: { name: '청년', description: '만 19~34세예요.' },
  HOUSING_ACCOUNT: { name: '청약통장 보유', description: '청약통장을 가지고 있어요.' },
}

export const simulatedProductNotice = '가상 상품이며 실제 예금이 아니고 예금자보호 대상이 아닙니다.'
