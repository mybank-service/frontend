import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import ErrorNotice from '../../components/ErrorNotice'
import { ApiError } from '../../lib/api'
import { koreanWon, rate, wonText } from '../../lib/format'
import { parseWholeNumber } from '../../lib/learning'
import {
  addRates,
  amountError,
  amountText,
  bestTerm,
  earlyTerminationRows,
  previewRequest,
  startPreview,
  type Preview,
} from '../../lib/savingsPreview'
import {
  fetchSavingsProduct,
  preferentialInfo,
  type PreferentialCode,
  type SavingsProduct,
  type SavingsProductDetail,
  type SavingsTerm,
} from '../../lib/savingsProducts'
import { CalculationError, ChoiceField, NumberField, ResultTable } from '../tools/parts'
import { SavingsNotice, paymentText, productFeature } from './savingsParts'
import '../../styles/banking-products.css'
import '../../styles/tools.css'
import './savings.css'

type Kind = 'deposits' | 'savings'
const listName = { deposits: '예금', savings: '적금' }

export default function SavingsProductPage({ kind }: { kind: Kind }) {
  const { code = '' } = useParams<{ code: string }>()
  const [params] = useSearchParams()
  const [detail, setDetail] = useState<SavingsProductDetail | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    fetchSavingsProduct(code, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setDetail(result)
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause)
      },
    )
    return () => controller.abort()
  }, [code, reload])

  if (error instanceof ApiError && error.code === 'PRODUCT_NOT_FOUND')
    return <ProductNotFound kind={kind} />
  if (error || !detail)
    return (
      <>
        <header className="page-title">
          <h1>{listName[kind]} 상품</h1>
        </header>
        {error ? (
          <>
            <ErrorNotice error={error} />
            <button className="button button-outline" onClick={() => setReload((n) => n + 1)}>
              다시 불러오기
            </button>
          </>
        ) : (
          <div className="empty-state" role="status">
            상품을 불러오고 있어요.
          </div>
        )}
      </>
    )
  if ((detail.item.category === 'SAVINGS') !== (kind === 'savings'))
    return <ProductNotFound kind={kind} />
  return <ProductDetail kind={kind} detail={detail} months={Number(params.get('months'))} />
}

export function ProductNotFound({ kind }: { kind: Kind }) {
  return (
    <>
      <header className="page-title">
        <h1>상품을 찾을 수 없어요</h1>
      </header>
      <div className="empty-state" role="alert">
        <p>주소가 바뀌었거나 {listName[kind]}에 없는 상품이에요.</p>
        <Link to={`/products/${kind}`} className="button button-primary small">
          {listName[kind]} 목록으로
        </Link>
      </div>
    </>
  )
}

/** Starting amounts for the form only; the product's own limits still apply. */
const exampleAmount = { TOTAL: 10000000, MONTHLY: 300000 }
const startAmount = ({ amount: limit }: SavingsProduct) =>
  Math.min(
    Math.max(exampleAmount[limit?.basis ?? 'TOTAL'], limit?.min ?? 0),
    limit?.max ?? Infinity,
  ).toLocaleString('ko-KR')

export function ProductDetail({
  kind,
  detail,
  months,
}: {
  kind: Kind
  detail: SavingsProductDetail
  /** Term chosen in the list; the best term is used when the product does not offer it. */
  months: number
}) {
  const { item: product, checkedOn } = detail
  const [term, setTerm] = useState<SavingsTerm>(
    () => product.terms.find((option) => option.months === months) ?? bestTerm(product),
  )
  const [text, setText] = useState(() => startAmount(product))
  const suffix = term.months ? ` (${term.months}개월)` : ''
  return (
    <>
      <header className="page-title">
        <div>
          <h1>{product.name}</h1>
          <p>{productFeature(product)}</p>
        </div>
        <Link to={`/products/${kind}`} className="text-button">
          {listName[kind]} 목록으로
          <AppIcon name="chevron" size={14} />
        </Link>
      </header>
      <section className="savings-summary" aria-label="금리">
        <dl className="savings-rates">
          <div>
            <dt>기본금리{suffix}</dt>
            <dd>연 {rate(term.baseRate)}%</dd>
          </div>
          <div>
            <dt>최고금리{suffix}</dt>
            <dd>연 {rate(term.maxRate)}%</dd>
            <dd className="savings-condition">
              {product.preferentials.length ? '우대 조건을 모두 채우면' : '우대 조건 없음'}
            </dd>
          </div>
        </dl>
        <p>
          <span className="tool-assumption">가상 상품</span> 세전, {checkedOn} 기준
        </p>
        {product.terms.length > 1 && (
          <details>
            <summary>기간별 금리 모두 보기</summary>
            <table className="tool-table">
              <thead>
                <tr>
                  <th scope="col">기간</th>
                  <th scope="col">기본금리</th>
                  <th scope="col">최고금리</th>
                </tr>
              </thead>
              <tbody>
                {product.terms.map((option) => (
                  <tr key={option.months}>
                    <th scope="row">{option.months}개월</th>
                    <td>연 {rate(option.baseRate)}%</td>
                    <td>연 {rate(option.maxRate)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      <MaturityPreview
        product={product}
        term={term}
        text={text}
        onTerm={setTerm}
        onText={setText}
      />
      <SimulationLink product={product} term={term} amount={parseWholeNumber(text)} />

      <section className="savings-section" aria-labelledby="savings-preferential">
        <h2 id="savings-preferential">우대 조건</h2>
        {product.preferentials.length ? (
          <ul className="savings-preferentials">
            {product.preferentials.map(({ code, rate: extra }) => (
              <li key={code}>
                <div>
                  <strong>{preferentialInfo[code].name}</strong>
                  <p>
                    {preferentialInfo[code].description}
                    {code === 'FULL_PAYMENT' && ' 한 번이라도 빠지면 사라지는 금리예요.'}
                  </p>
                </div>
                <span>+{rate(extra)}%p</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>우대 조건이 없어요. 누구나 기본금리를 받아요.</p>
        )}
      </section>

      <section className="savings-section" aria-labelledby="savings-join">
        <h2 id="savings-join">가입 금액과 나이</h2>
        <dl className="bank-product-detail-terms">
          <div>
            <dt>가입 금액</dt>
            <dd>
              {amountText(product)}
              {product.amount && ` (${koreanWon(product.amount.unit)} 단위)`}
            </dd>
          </div>
          <div>
            <dt>나이</dt>
            <dd>{product.age ? `만 ${product.age.min}~${product.age.max}세만` : '누구나 가능'}</dd>
          </div>
          <div>
            <dt>넣는 방법</dt>
            <dd>{paymentText[product.payment]}</dd>
          </div>
        </dl>
      </section>

      <section className="savings-section" aria-labelledby="savings-early">
        <h2 id="savings-early">중도해지 이율</h2>
        {term.months === null ? (
          <p>만기가 없어 언제 찾아도 이율이 깎이지 않아요.</p>
        ) : (
          <>
            <p>만기 전에 해지하면 약정 금리보다 낮은 이율을 받아요.</p>
            <table className="tool-table tool-statement">
              <caption>{term.months}개월 상품 기준 · 가정값 · 세전</caption>
              <tbody>
                {earlyTerminationRows(detail.earlyTermination, term.months).map(
                  ({ rule, label }) => (
                    <tr key={rule.minMonths}>
                      <th scope="row">{label}</th>
                      <td>
                        {rule.fixedRate !== null
                          ? `연 ${rate(rule.fixedRate)}%`
                          : `약정 금리의 ${Math.round(Number(rule.ratioOfContractRate) * 100)}%`}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </>
        )}
      </section>
      <SavingsNotice checkedOn={checkedOn} />
    </>
  )
}

export function SimulationLink({
  product,
  term,
  amount,
}: {
  product: SavingsProduct
  term: SavingsTerm
  /** Left out of the address while the product cannot take it. */
  amount: number | null
}) {
  // The parking account comes with every sandbox, so there is nothing to choose.
  const to =
    term.months === null
      ? '/simulation'
      : `/simulation?product=${encodeURIComponent(term.simulationCode ?? product.code)}&term=${term.months}${amountError(product, amount) ? '' : `&amount=${amount}`}`
  return (
    <div className="savings-join">
      <Link to={to} className="button button-primary">
        {term.months === null ? '모의 운용에서 써 보기' : '모의 운용에서 가입해 보기'}
      </Link>
      <p>
        {term.months === null
          ? '모의 운용을 시작하면 파킹통장이 함께 열려요.'
          : product.preferentials.length
            ? '우대금리는 모의 운용에서 조건을 실제로 채운 만큼 받아요.'
            : `연 ${rate(term.baseRate)}%로 운용해요.`}{' '}
        고객 로그인이 필요해요.
      </p>
    </div>
  )
}

function MaturityPreview({
  product,
  term,
  text,
  onTerm,
  onText,
}: {
  product: SavingsProduct
  term: SavingsTerm
  /** The amount as typed. */
  text: string
  onTerm: (term: SavingsTerm) => void
  onText: (text: string) => void
}) {
  const limit = product.amount
  const path = product.category === 'SAVINGS' ? 'monthlyDeposit' : 'principal'
  const [met, setMet] = useState<PreferentialCode[]>(() =>
    // Only people within the age range can join, and they always get this one.
    product.preferentials.flatMap(({ code }) => (code === 'YOUTH' ? [code] : [])),
  )
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<{
    request: unknown
    preview?: Preview
    error?: unknown
  }>()
  const amount = parseWholeNumber(text)
  const inputError = amountError(product, amount)
  const annualRate = addRates([
    term.baseRate,
    ...product.preferentials.filter(({ code }) => met.includes(code)).map((item) => item.rate),
  ])
  const request = useMemo(
    () =>
      amount === null || inputError ? null : previewRequest(product, term, amount, annualRate),
    // `attempt` makes a fresh request object, which is what sends the calculation again.
    [product, term, amount, inputError, annualRate, attempt],
  )
  useEffect(() => {
    if (request) return startPreview(request, (done) => setOutcome({ request, ...done }))
  }, [request])
  const settled = !!request && outcome?.request === request
  const error = settled ? outcome.error : undefined
  const serverError = error instanceof ApiError ? (error.fieldErrors[path] ?? '') : ''
  const options = Object.fromEntries(
    product.terms.map((option) => [`m${option.months}`, `${option.months}개월`]),
  )

  return (
    <section className="savings-section" aria-labelledby="savings-preview">
      <h2 id="savings-preview">{term.months ? '만기 금액 미리 보기' : '이자 미리 보기'}</h2>
      <div className="tool-layout">
        <form className="tool-form" noValidate onSubmit={(event) => event.preventDefault()}>
          {term.months !== null && (
            <ChoiceField
              name="termMonths"
              legend="기간"
              options={options}
              value={`m${term.months}`}
              onChange={(value) =>
                onTerm(product.terms.find((option) => `m${option.months}` === value) ?? term)
              }
            />
          )}
          <NumberField
            path={path}
            label={path === 'monthlyDeposit' ? '매달 넣을 금액' : '맡길 금액'}
            unit="원"
            value={text}
            onChange={onText}
            help={
              limit ? `${amountText(product)}, ${koreanWon(limit.unit)} 단위` : '원 단위로 입력'
            }
            error={inputError || serverError}
            reading
          />
          {product.preferentials.length > 0 && (
            <fieldset className="savings-checks">
              <legend>채울 수 있는 우대 조건</legend>
              {product.preferentials.map(({ code, rate: extra }) => (
                <label key={code}>
                  <input
                    type="checkbox"
                    checked={met.includes(code)}
                    disabled={code === 'YOUTH'}
                    onChange={(event) =>
                      setMet(
                        event.target.checked ? [...met, code] : met.filter((one) => one !== code),
                      )
                    }
                  />
                  <span>
                    {preferentialInfo[code].name}
                    {code === 'YOUTH' && ' (가입하면 항상 받아요)'}
                  </span>
                  <span>+{rate(extra)}%p</span>
                </label>
              ))}
            </fieldset>
          )}
          <p className="savings-applied">
            적용 금리 <strong>연 {rate(annualRate)}%</strong>
          </p>
        </form>
        <div className="tool-result" aria-busy={!!request && !settled}>
          <PreviewResult
            product={product}
            preview={request && !error ? outcome?.preview : undefined}
            pending={!!request && !settled}
            invalid={!request}
          />
          {!!error && (
            <>
              <CalculationError error={error} fields={[path]} />
              <button
                type="button"
                className="button button-outline"
                onClick={() => setAttempt((n) => n + 1)}
              >
                다시 계산하기
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export function PreviewResult({
  product,
  preview,
  pending,
  invalid,
}: {
  product: SavingsProduct
  preview?: Preview
  pending: boolean
  invalid: boolean
}) {
  const parking = product.payment === 'ANYTIME'
  return (
    <div className={pending && preview ? 'tool-result-stale' : undefined}>
      <div role="status">
        {preview ? (
          <p className="tool-headline">
            {parking ? '한 달 맡기면' : '만기에'} <strong>{wonText(preview.payout)}</strong>
            <span>세금을 뗀 이자 {wonText(preview.interestAfterTax)}이 들어 있어요.</span>
          </p>
        ) : invalid ? (
          <p className="empty-state">금액을 확인하면 받는 돈을 보여 드려요.</p>
        ) : (
          pending && <p className="empty-state">계산하고 있어요.</p>
        )}
      </div>
      {preview && (
        <>
          <ResultTable
            caption={`${preview.months}개월 · 연 ${rate(preview.annualRate)}% · 단리 · 일반과세`}
            rows={[
              ['원금', wonText(preview.paid)],
              ['세전 이자', wonText(preview.interest)],
              ['세금', wonText(preview.tax)],
              ['세후 이자', wonText(preview.interestAfterTax)],
              ['받는 돈', wonText(preview.payout), true],
            ]}
          />
          {product.payment === 'FLEXIBLE' && (
            <p className="tool-chart-note">매달 같은 금액을 넣는다고 가정했어요.</p>
          )}
          {parking && (
            <p className="tool-chart-note">
              한 달을 1년의 12분의 1로 계산했어요. 모의 운용은 날짜로 계산해 조금 달라요.
            </p>
          )}
        </>
      )}
    </div>
  )
}
