import { brand } from './brand'
import { ApiError } from './api'
import { rate, won } from './format'
import { fetchHousingPolicy, type HousingPolicy } from './housing'
import { fetchRules, parseWholeNumber, type RuleProduct } from './learning'
import { amountError, bestTerm } from './savingsPreview'
import {
  fetchSavingsProducts,
  preferentialInfo,
  type PreferentialCode,
  type SavingsProduct,
  type SavingsTerm,
} from './savingsProducts'
import {
  subscribableProducts,
  type Labeled,
  type OpenAccountRequest,
  type PreferentialStatus,
  type Sandbox,
  type SimAccount,
} from './simulation'

export const HOUSING = 'HOUSING'
/** The simulation takes housing payments in this unit; the limits come from the policy response. */
const HOUSING_UNIT = 10000
/** Monthly pay from which the simulation counts the salary transfer (bank-products.md 6.2). */
const SALARY_TRANSFER_MIN = 500000

/** The parts of the housing policy the simulation shows. */
export interface HousingTerms {
  checkedOn: string
  deposit: Pick<HousingPolicy['deposit'], 'minMonthly' | 'maxMonthly' | 'nationalMonthlyCap'>
  rates: Pick<HousingPolicy['rates'][number], 'overMonths' | 'general'>[]
}

export interface OpenCatalog {
  products: SavingsProduct[]
  housing: HousingTerms | null
  /** The housing account could not be offered because its policy facts did not load. */
  housingFailed: boolean
}

/** Every account of a server that knows the catalog products carries `appliedRate`. */
export const supportsCatalog = (sandbox: Sandbox) =>
  sandbox.accounts.some((account) => account.appliedRate !== undefined)

export const activeHousing = (accounts: SimAccount[]) =>
  accounts.find((account) => account.kind === 'HOUSING_SUBSCRIPTION' && account.status === 'ACTIVE')

/** Products that can be opened now, each with only the terms the server accepts. */
export const openableProducts = (items: SavingsProduct[], catalog: boolean) =>
  items
    .filter((product) => product.payment !== 'ANYTIME')
    .map((product) => ({
      ...product,
      terms: catalog ? product.terms : product.terms.filter((term) => term.simulationCode),
    }))
    .filter((product) => product.terms.length > 0)

/** The housing account in the shape of the other products; its rate depends on the months held. */
export function housingProduct({ deposit, rates }: HousingTerms): SavingsProduct {
  return {
    code: HOUSING,
    category: 'SAVINGS',
    name: `${brand.name} 청약통장`,
    payment: 'FIXED',
    terms: [
      {
        months: null,
        baseRate: rates[0]?.general ?? '0.000',
        maxRate: rates.at(-1)?.general ?? '0.000',
        simulationCode: null,
      },
    ],
    preferentials: [],
    amount: {
      basis: 'MONTHLY',
      min: deposit.minMonthly,
      max: deposit.maxMonthly,
      unit: HOUSING_UNIT,
    },
    age: null,
  }
}

/** The `TD_*` and `IS_*` rows of the rate table as two products, for a server without a catalog. */
export function productsFromRules(rules: RuleProduct[]): SavingsProduct[] {
  const rows = subscribableProducts(rules)
  return (['TIME_DEPOSIT', 'INSTALLMENT_SAVINGS'] as const).flatMap((kind) => {
    const terms = rows.filter((row) => row.kind === kind)
    if (!terms.length) return []
    const deposit = kind === 'TIME_DEPOSIT'
    return {
      code: deposit ? 'DEP_BASIC' : 'SAV_BASIC',
      category: deposit ? 'DEPOSIT' : 'SAVINGS',
      name: `${brand.name} ${deposit ? '정기예금' : '정기적금'}`,
      payment: deposit ? 'LUMP' : 'FIXED',
      terms: terms.map((row) => ({
        months: row.termMonths,
        baseRate: row.annualRate,
        maxRate: row.annualRate,
        simulationCode: row.code,
      })),
      preferentials: [],
      amount: {
        basis: deposit ? 'TOTAL' : 'MONTHLY',
        min: terms[0].minAmount,
        max: terms[0].maxAmount,
        unit: 1,
      },
      age: null,
    } satisfies SavingsProduct
  })
}

export async function fetchOpenCatalog(
  catalog: boolean,
  signal?: AbortSignal,
): Promise<OpenCatalog> {
  const [products, housing] = await Promise.all([
    fetchSavingsProducts(undefined, signal).then(
      (list) => openableProducts(list.items, catalog),
      async (error: unknown) => {
        // An older server does not know the address and answers 403 or 404.
        if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error
        return productsFromRules((await fetchRules(signal)).products)
      },
    ),
    catalog ? fetchHousingPolicy(signal).catch(() => null) : null,
  ])
  return {
    products: housing ? [...products, housingProduct(housing)] : products,
    housing,
    housingFailed: catalog && !housing,
  }
}

/**
 * Reads `?product=&term=&amount=` against the products on offer; null when nothing matches. An
 * amount the product cannot take comes back as an empty string.
 */
export function wantedProduct(products: SavingsProduct[], search: string) {
  const query = new URLSearchParams(search)
  const code = query.get('product')
  if (!code) return null
  const value = parseWholeNumber(query.get('amount') ?? '')
  const amountFor = (product: SavingsProduct) =>
    value === null || amountError(product, value) ? '' : value.toLocaleString('ko-KR')
  for (const product of products) {
    const term = product.terms.find((option) => option.simulationCode === code)
    if (term) return { product, term, amount: amountFor(product) }
  }
  const product = products.find((item) => item.code === code)
  if (!product) return null
  const term = product.terms.find((option) => String(option.months) === query.get('term'))
  return { product, term: term ?? bestTerm(product), amount: amountFor(product) }
}

/** The product part of the address alone, kept until the sandbox is there to open it. */
export function wantedSearch(search: string) {
  const query = new URLSearchParams(search)
  const kept = new URLSearchParams()
  for (const key of ['product', 'term', 'amount']) {
    const value = query.get(key)
    if (value) kept.set(key, value)
  }
  return kept.has('product') ? `?${kept.toString()}` : ''
}

/** `TD_12` style codes carry their own term; catalog products send it separately. */
export function openRequest(
  product: SavingsProduct,
  term: SavingsTerm,
  amount: number,
  youth: boolean,
): OpenAccountRequest {
  if (term.simulationCode) return { productCode: term.simulationCode, amount }
  return {
    productCode: product.code,
    amount,
    ...(term.months === null ? {} : { termMonths: term.months }),
    ...(product.age ? { youth } : {}),
  }
}

export const preferentialName = (code: string) =>
  preferentialInfo[code as PreferentialCode]?.name ?? code

const preferentialStatuses: Record<PreferentialStatus, Labeled> = {
  MET: { label: '충족', tone: 'ok' },
  NOT_MET: { label: '미충족', tone: 'done' },
  PENDING: { label: '만기에 확정', tone: 'info' },
}
export const preferentialStatus = (status: string): Labeled =>
  preferentialStatuses[status as PreferentialStatus] ?? { label: status, tone: 'info' }

/** What to expect before joining. The server decides on joining; this only explains why. */
export function preferentialGuide(
  { code, rate: extra }: { code: string; rate: string },
  { monthlyIncome, accounts }: Pick<Sandbox, 'monthlyIncome' | 'accounts'>,
): Labeled & { reason: string } {
  const answer = (met: boolean, yes: string, no: string) =>
    met
      ? { label: '받아요', tone: 'ok' as const, reason: yes }
      : { label: '못 받아요', tone: 'done' as const, reason: no }
  switch (code) {
    case 'SALARY_TRANSFER':
      return answer(
        monthlyIncome >= SALARY_TRANSFER_MIN,
        '월 급여가 50만 원 이상이라 급여이체 우대를 받아요.',
        '월 급여가 50만 원보다 적어 급여이체 우대를 받을 수 없어요.',
      )
    case 'AUTO_TRANSFER':
      return answer(true, '모의 운용은 자동이체로 납입해서 받아요.', '')
    case 'YOUTH':
      return answer(true, '이 상품에 가입할 수 있는 나이면 항상 받아요.', '')
    case 'CARD_SPEND':
      return answer(false, '', '모의 운용에는 카드가 없어 카드 실적은 채울 수 없어요.')
    case 'FIRST_DEAL':
      return answer(
        accounts.every(({ kind }) => kind === 'PARKING' || kind === 'HOUSING_SUBSCRIPTION'),
        '이 모의 운용에서 처음 여는 예금과 적금이라 받아요.',
        '이 모의 운용에서 이미 예금과 적금을 연 적이 있어 받을 수 없어요.',
      )
    case 'HOUSING_ACCOUNT':
      return answer(
        !!activeHousing(accounts),
        '청약통장을 가지고 있어 받아요.',
        `청약통장을 먼저 만들면 ${rate(extra)}%p를 더 받아요.`,
      )
    case 'FULL_PAYMENT':
      return {
        label: '만기에 확정',
        tone: 'info',
        reason: '한 번도 빠지지 않고 납입하면 받아요. 한 번이라도 미납이면 사라져요.',
      }
    default:
      return { label: '가입 뒤 확인', tone: 'info', reason: '가입하면 받는지 알려 드려요.' }
  }
}

/** A missed payment took the full-payment rate away; an early close loses every rate anyway. */
export const lostFullPayment = (account: SimAccount) =>
  account.status !== 'CLOSED_EARLY' &&
  (account.missedCount ?? 0) > 0 &&
  !!account.preferentials?.some(
    ({ code, status }) => code === 'FULL_PAYMENT' && status === 'NOT_MET',
  )

/** The rate to show first and a note on where it comes from. */
export function accountRate(account: SimAccount): { rate: string; note: string } {
  const applied = account.appliedRate ?? account.annualRate
  if (account.kind === 'HOUSING_SUBSCRIPTION')
    return { rate: applied, note: account.status === 'ACTIVE' ? '지금 해지하면' : '해지한 날 기준' }
  if (!account.preferentials?.length) return { rate: account.annualRate, note: '' }
  if (account.status === 'CLOSED_EARLY') return { rate: account.annualRate, note: '기본금리' }
  return { rate: applied, note: `기본 ${rate(account.annualRate)}%` }
}

/** Only the first boundary is "more than"; the later ones include the month itself. */
export const housingRateFrom = (rates: HousingTerms['rates'], index: number) =>
  index === 1
    ? `${rates[index].overMonths}개월을 넘기면`
    : `${rates[index].overMonths}개월을 채우면`

/** The next higher rate of the housing account, or null at the top. */
export function nextHousingRate(rates: HousingTerms['rates'], current: string, elapsed: number) {
  const index = rates.findIndex((row) => Number(row.general) > Number(current))
  if (index < 0) return null
  const left = rates[index].overMonths - elapsed
  return {
    rate: rates[index].general,
    text: `${housingRateFrom(rates, index)}${index > 1 && left > 0 ? ` (${left}개월 남음)` : ''}`,
  }
}

const regions: Record<string, string> = {
  REGULATED: '규제지역',
  CAPITAL: '수도권(규제지역 제외)',
  NON_CAPITAL: '수도권 밖(규제지역 제외)',
}
export const regionLabel = (region: string) => regions[region] ?? region

/** Time or payments still missing, or that there is nothing left to wait for. */
export const remaining = (required: number, actual: number, unit: string) =>
  actual >= required ? '채움' : `${required - actual}${unit} 남음`

/** Why the amount does not fit the parking balance, or an empty string. */
export const parkingError = (product: SavingsProduct, amount: number, parking: number) =>
  amount > parking
    ? `파킹통장 잔액(${won(parking)})보다 많아요. ${product.payment === 'LUMP' ? '맡길 돈' : '첫 달 돈'}은 파킹통장에서 나가요.`
    : ''
