import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../lib/api'
import { rate, won } from '../lib/format'
import { parseWholeNumber } from '../lib/learning'
import { amountError, amountText, bestTerm } from '../lib/savingsPreview'
import type { SavingsProduct, SavingsTerm } from '../lib/savingsProducts'
import {
  simulationErrorMessage,
  type OpenAccountRequest,
  type Sandbox,
  type SimAccount,
} from '../lib/simulation'
import {
  HOUSING,
  accountRate,
  activeHousing,
  fetchOpenCatalog,
  housingRateFrom,
  openRequest,
  parkingError,
  supportsCatalog,
  wantedProduct,
  type HousingTerms,
  type OpenCatalog,
} from '../lib/simulationProducts'
import AppIcon from '../components/AppIcon'
import ConfirmDialog from '../components/ConfirmDialog'
import ErrorNotice from '../components/ErrorNotice'
import { PreferentialGuide, PreferentialResult } from '../components/sim/Preferentials'
import SimField from '../components/sim/SimField'
import { ChoiceField } from './tools/parts'
import '../styles/tools.css'

const groups: [string, (product: SavingsProduct) => boolean][] = [
  ['예금', (product) => product.category === 'DEPOSIT'],
  ['적금', (product) => product.category === 'SAVINGS' && product.code !== HOUSING],
  ['청약통장', (product) => product.code === HOUSING],
]

interface Draft {
  product: SavingsProduct
  term: SavingsTerm
  amount: string
  youth: boolean
  /** Input errors are shown from the first attempt to join. */
  checked: boolean
}

export default function OpenAccountPanel({
  sandbox,
  busy,
  pending,
  search,
  onSearchUsed,
  onOpen,
}: {
  sandbox: Sandbox
  busy: boolean
  pending: boolean
  /** `?product=&term=&amount=` from a product page; its join dialog opens once the products are here. */
  search: string
  onSearchUsed: () => void
  onOpen: (body: OpenAccountRequest, setError: (error: unknown) => void) => Promise<Sandbox | null>
}) {
  const [catalog, setCatalog] = useState<OpenCatalog | null>(null)
  const [catalogError, setCatalogError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [opened, setOpened] = useState<SimAccount | null>(null)
  const errorBox = useRef<HTMLDivElement>(null)
  const openedBox = useRef<HTMLDivElement>(null)
  const catalogServer = supportsCatalog(sandbox)
  const housing = activeHousing(sandbox.accounts)

  useEffect(() => {
    const controller = new AbortController()
    setCatalogError(null)
    fetchOpenCatalog(catalogServer, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setCatalog(result)
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setCatalogError(cause)
      },
    )
    return () => controller.abort()
  }, [catalogServer, reload])

  function choose(product: SavingsProduct, term = bestTerm(product), amount = '') {
    setError(null)
    setOpened(null)
    setDraft({ product, term, amount, youth: false, checked: false })
  }

  useEffect(() => {
    if (!catalog || !search) return
    const wanted = wantedProduct(catalog.products, search)
    // Keep the address while the housing policy is missing, so that a retry can still open it.
    if (!wanted && catalog.housingFailed && search.includes(`product=${HOUSING}`)) return
    onSearchUsed()
    if (!wanted) return
    // Closing the dialog returns the focus here, next to the other products.
    document.getElementById(`sim-open-${wanted.product.code}`)?.focus()
    if (wanted.product.code !== HOUSING || !housing)
      choose(wanted.product, wanted.term, wanted.amount)
  }, [catalog, search])
  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  useEffect(() => {
    if (opened) openedBox.current?.focus()
  }, [opened])

  const amount = draft ? parseWholeNumber(draft.amount) : null
  const localError = draft
    ? amountError(draft.product, amount) ||
      parkingError(draft.product, amount ?? 0, sandbox.summary.parkingBalance)
    : ''

  async function submit() {
    if (!draft || pending) return
    setDraft({ ...draft, checked: true })
    if (draft.product.age && !draft.youth) {
      document.getElementById('sim-open-youth')?.focus()
      return
    }
    if (amount === null || localError) {
      document.getElementById('sim-open-amount')?.focus()
      return
    }
    const known = new Set(sandbox.accounts.map((account) => account.id))
    const result = await onOpen(
      openRequest(draft.product, draft.term, amount, draft.youth),
      setError,
    )
    if (!result) return
    setDraft(null)
    setOpened(result.accounts.filter((account) => !known.has(account.id)).at(-1) ?? null)
  }

  return (
    <section className="sim-panel" aria-labelledby="sim-open-title">
      <div className="sim-panel-heading">
        <h2 id="sim-open-title">상품 가입</h2>
        <p>가상 상품이고 금리는 가정값이에요. 넣는 돈은 파킹통장에서 나가요.</p>
      </div>
      <div role="status" tabIndex={-1} ref={openedBox} className="sim-opened-box">
        {opened && <OpenedAccount account={opened} />}
      </div>
      {catalogError ? (
        <div className="sim-load-error">
          <ErrorNotice error={catalogError} message="상품 목록을 불러오지 못했습니다." />
          <button
            type="button"
            className="button button-outline small"
            onClick={() => setReload((count) => count + 1)}
          >
            다시 불러오기
          </button>
        </div>
      ) : !catalog ? (
        <p className="sim-empty-note" role="status">
          상품 목록을 불러오고 있습니다.
        </p>
      ) : (
        <>
          <ProductButtons
            products={catalog.products}
            housing={housing}
            busy={busy}
            onChoose={choose}
          />
          {catalog.housingFailed && (
            <p className="sim-help">
              청약통장 정보를 불러오지 못했어요.{' '}
              <button
                type="button"
                className="sim-link-button"
                onClick={() => setReload((count) => count + 1)}
              >
                다시 불러오기
              </button>
            </p>
          )}
        </>
      )}
      <ConfirmDialog
        open={!!draft}
        title={draft ? `${draft.product.name} 가입` : '상품 가입'}
        confirmLabel="가입"
        pendingLabel="가입하는 중…"
        pending={pending}
        onConfirm={() => void submit()}
        onClose={() => setDraft(null)}
      >
        {draft && (
          <form
            noValidate
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              void submit()
            }}
          >
            <JoinTerms
              product={draft.product}
              term={draft.term}
              sandbox={sandbox}
              housing={catalog?.housing ?? null}
              onTerm={(term) => setDraft({ ...draft, term })}
            />
            {draft.product.age && (
              <div className="sim-open-youth">
                <label className="sim-check">
                  <input
                    id="sim-open-youth"
                    type="checkbox"
                    checked={draft.youth}
                    aria-invalid={draft.checked && !draft.youth}
                    aria-describedby={
                      draft.checked && !draft.youth ? 'sim-open-youth-error' : undefined
                    }
                    onChange={(event) => setDraft({ ...draft, youth: event.target.checked })}
                  />
                  <span>
                    만 {draft.product.age.min}~{draft.product.age.max}세예요.
                    <small>생년월일은 받지 않아요.</small>
                  </span>
                </label>
                {draft.checked && !draft.youth && (
                  <p className="sim-error" id="sim-open-youth-error">
                    이 나이만 가입할 수 있어요. 맞으면 표시해 주세요.
                  </p>
                )}
              </div>
            )}
            <SimField
              id="sim-open-amount"
              label={draft.product.payment === 'LUMP' ? '맡길 금액' : '매달 넣을 금액'}
              unit="원"
              money
              value={draft.amount}
              onChange={(text) => setDraft({ ...draft, amount: text })}
              error={
                (draft.checked && localError) ||
                (error instanceof ApiError && error.fieldErrors.amount) ||
                undefined
              }
              help={`${amountText(draft.product)}, 파킹통장 잔액 ${won(sandbox.summary.parkingBalance)}`}
            />
            <p className="sim-help">{joinNote(draft.product)}</p>
            <div ref={errorBox}>
              <ErrorNotice error={error} message={simulationErrorMessage(error)} />
            </div>
          </form>
        )}
      </ConfirmDialog>
    </section>
  )
}

function joinNote(product: SavingsProduct) {
  if (product.payment === 'LUMP')
    return '만기일에 원금과 세금을 뗀 이자가 파킹통장으로 들어와요. 만기 전에 해지하면 낮은 이율을 받아요.'
  const pay =
    '오늘 1회차를 넣고 매달 같은 날 자동이체해요. 그날 파킹통장 잔액이 모자라면 미납이고 다시 시도하지 않아요.'
  if (product.code === HOUSING) return `${pay} 만기가 없어 해지할 때까지 넣어요.`
  return product.payment === 'FLEXIBLE'
    ? `${pay} 모의 운용에서는 매달 같은 금액을 넣어요.`
    : `${pay} 만기 전에 해지하면 낮은 이율을 받아요.`
}

/** `6, 12, 24개월`, or nothing for the housing account. */
const termsText = (product: SavingsProduct) => {
  const months = product.terms.flatMap((term) => (term.months === null ? [] : [term.months]))
  return months.length ? `${months.join(', ')}개월` : '만기 없음'
}

export function ProductButtons({
  products,
  housing,
  busy,
  onChoose,
}: {
  products: SavingsProduct[]
  /** The account already open; one person can have only one. */
  housing?: SimAccount
  busy: boolean
  onChoose: (product: SavingsProduct) => void
}) {
  return groups.map(([label, belongs]) => {
    const items = products.filter(belongs)
    if (!items.length) return null
    return (
      <div key={label} className="sim-open-group">
        <h3>{label}</h3>
        <ul>
          {items.map((product) => {
            const term = bestTerm(product)
            const content = (
              <>
                <strong>{product.name}</strong>
                <span className="sim-open-rate">
                  {product.code === HOUSING
                    ? `기간에 따라 연 ${rate(term.baseRate)}~${rate(term.maxRate)}%`
                    : product.preferentials.length
                      ? `기본 ${rate(term.baseRate)}%, 최고 ${rate(term.maxRate)}%`
                      : `연 ${rate(term.baseRate)}%`}
                  {product.terms.length > 1 && ` (${term.months}개월)`}
                </span>
                <small>
                  {product.code === HOUSING && housing
                    ? '이미 가지고 있어요. 계좌 보기'
                    : `${termsText(product)}, ${amountText(product)}`}
                </small>
              </>
            )
            const id = `sim-open-${product.code}`
            return (
              <li key={product.code}>
                {product.code === HOUSING && housing ? (
                  <Link
                    id={id}
                    className="sim-open-product"
                    to={`/simulation/accounts/${encodeURIComponent(housing.id)}`}
                  >
                    {content}
                    <AppIcon name="chevron" size={16} />
                  </Link>
                ) : (
                  <button
                    id={id}
                    type="button"
                    className="sim-open-product"
                    disabled={busy}
                    onClick={() => onChoose(product)}
                  >
                    {content}
                    <AppIcon name="chevron" size={16} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    )
  })
}

/** Rates and conditions of the chosen product, above the inputs of the join dialog. */
export function JoinTerms({
  product,
  term,
  sandbox,
  housing,
  onTerm,
}: {
  product: SavingsProduct
  term: SavingsTerm
  sandbox: Pick<Sandbox, 'monthlyIncome' | 'accounts'>
  housing: HousingTerms | null
  onTerm: (term: SavingsTerm) => void
}) {
  if (product.code === HOUSING)
    return (
      <>
        <p className="sim-open-answer">
          오래 둘수록 금리가 올라요. <strong>최고 연 {rate(term.maxRate)}%</strong>
        </p>
        {housing && (
          <>
            <ul className="sim-preferentials">
              {housing.rates.map(
                (row, index) =>
                  index > 0 && (
                    <li key={row.overMonths}>
                      <span className="sim-preferential-head">
                        {housingRateFrom(housing.rates, index)}{' '}
                        <strong>연 {rate(row.general)}%</strong>
                      </span>
                    </li>
                  ),
              )}
            </ul>
            <p className="sim-help">
              한 사람이 하나만 가질 수 있어요. 국민주택은 매달{' '}
              {won(housing.deposit.nationalMonthlyCap)}까지만 인정해요. 제도 확인일{' '}
              {housing.checkedOn}
            </p>
          </>
        )}
      </>
    )
  return (
    <>
      {product.terms.length > 1 && (
        <ChoiceField<string>
          name="sim-open-term"
          legend="기간"
          options={Object.fromEntries(
            product.terms.map((option) => [`m${option.months}`, `${option.months}개월`]),
          )}
          value={`m${term.months}`}
          onChange={(value) =>
            onTerm(product.terms.find((option) => `m${option.months}` === value) ?? term)
          }
        />
      )}
      <p className="sim-open-answer" role="status">
        {product.terms.length === 1 && `${term.months}개월 `}
        <strong>기본 연 {rate(term.baseRate)}%</strong>
        {product.preferentials.length > 0 && (
          <>
            {' '}
            <strong>최고 연 {rate(term.maxRate)}%</strong>
          </>
        )}
      </p>
      {product.preferentials.length > 0 && (
        <>
          <h3 className="sim-open-subtitle">지금 받을 수 있는 우대금리</h3>
          <PreferentialGuide preferentials={product.preferentials} sandbox={sandbox} />
        </>
      )}
    </>
  )
}

export function OpenedAccount({ account }: { account: SimAccount }) {
  const { rate: shown, note } = accountRate(account)
  return (
    <div className="sim-flash sim-opened">
      <AppIcon name="check" size={16} />
      <div>
        <strong>{account.name}에 가입했어요.</strong>{' '}
        {account.kind === 'HOUSING_SUBSCRIPTION'
          ? '오래 둘수록 금리가 올라요.'
          : `지금 기준 연 ${rate(shown)}%${note ? ` (${note})` : ''}예요.`}
        <PreferentialResult account={account} />
      </div>
    </div>
  )
}
