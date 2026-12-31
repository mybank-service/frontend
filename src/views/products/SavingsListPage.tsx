import { useEffect, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import ErrorNotice from '../../components/ErrorNotice'
import { rate } from '../../lib/format'
import { amountText, rankProducts } from '../../lib/savingsPreview'
import {
  fetchSavingsProducts,
  preferentialInfo,
  type SavingsProduct,
  type SavingsProductList,
} from '../../lib/savingsProducts'
import { ChoiceField } from '../tools/parts'
import { SavingsNotice, productFeature } from './savingsParts'
import '../../styles/banking-products.css'
import '../../styles/tools.css'
import './savings.css'

type Kind = 'deposits' | 'savings'
const copy = {
  deposits: { title: '예금', text: '목돈을 맡기고 이자를 받는 가상 상품이에요.' },
  savings: { title: '적금', text: '매달 조금씩 모아 목돈을 만드는 가상 상품이에요.' },
}
// Keys are not plain numbers because those would be listed before "전체".
const termOptions = { all: '전체', m6: '6개월', m12: '12개월', m24: '24개월', m36: '36개월' }
type TermOption = keyof typeof termOptions

export default function SavingsListPage({ kind }: { kind: Kind }) {
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState<SavingsProductList | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    // Deposits cover two categories, which one filtered request cannot ask for.
    fetchSavingsProducts(kind === 'savings' ? 'SAVINGS' : undefined, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setList(result)
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause)
      },
    )
    return () => controller.abort()
  }, [kind, reload])
  const chosen = `m${params.get('months')}`
  const term = chosen in termOptions ? (chosen as TermOption) : 'all'

  return (
    <>
      <header className="page-title">
        <div>
          <h1>{copy[kind].title}</h1>
          <p>{copy[kind].text}</p>
        </div>
      </header>
      <nav className="tool-tabs" aria-label="예금과 적금">
        <NavLink to="/products/deposits">예금</NavLink>
        <NavLink to="/products/savings">적금</NavLink>
      </nav>
      <div className="savings-filter">
        <ChoiceField
          name="months"
          legend="맡길 기간"
          options={termOptions}
          value={term}
          onChange={(value) =>
            setParams(value === 'all' ? {} : { months: value.slice(1) }, {
              replace: true,
              state: { keepScroll: true },
            })
          }
        />
      </div>
      {error ? (
        <>
          <ErrorNotice error={error} />
          <button className="button button-outline" onClick={() => setReload((n) => n + 1)}>
            다시 불러오기
          </button>
        </>
      ) : !list ? (
        <div className="empty-state" role="status">
          상품을 불러오고 있어요.
        </div>
      ) : (
        <SavingsProductCards
          kind={kind}
          items={list.items.filter(
            (item) => (item.category === 'SAVINGS') === (kind === 'savings'),
          )}
          months={term === 'all' ? null : Number(term.slice(1))}
          checkedOn={list.checkedOn}
        />
      )}
      <SavingsNotice checkedOn={list?.checkedOn} />
    </>
  )
}

export function SavingsProductCards({
  kind,
  items,
  months,
  checkedOn,
}: {
  kind: Kind
  items: SavingsProduct[]
  months: number | null
  checkedOn: string
}) {
  const ranked = rankProducts(items, months)
  return (
    <section aria-labelledby="savings-list-title">
      <h2 id="savings-list-title" className="savings-count" role="status">
        {months === null ? '전체' : `${months}개월`} 상품 {ranked.length}개
      </h2>
      <p className="savings-order">
        최고금리가 높은 순서예요. 같으면 기본금리가 높은 상품이 먼저예요.
        {months === null && ' 기간이 여럿이면 금리가 가장 높은 기간을 보여 줘요.'} 금리는 세전,{' '}
        {checkedOn} 기준이에요.
        {kind === 'deposits' && months !== null && ' 파킹통장은 만기가 없어 기간을 고르면 빠져요.'}
      </p>
      {ranked.length ? (
        <ul className="savings-list">
          {ranked.map(({ product, term }) => {
            const suffix = term.months ? ` (${term.months}개월)` : ''
            const conditions = product.preferentials.map(({ code }) => preferentialInfo[code].name)
            return (
              <li key={product.code} className="bank-product-card savings-card">
                <div className="bank-product-copy">
                  <span className="bank-product-tag">
                    {product.category === 'PARKING' ? '파킹통장' : copy[kind].title}
                  </span>
                  <h3>
                    <Link
                      to={`/products/${kind}/${product.code}${term.months ? `?months=${term.months}` : ''}`}
                    >
                      {product.name}
                    </Link>
                  </h3>
                  <p>{productFeature(product)}</p>
                </div>
                <dl className="savings-rates">
                  <div>
                    <dt>기본금리{suffix}</dt>
                    <dd>연 {rate(term.baseRate)}%</dd>
                  </div>
                  <div>
                    <dt>최고금리{suffix}</dt>
                    <dd>연 {rate(term.maxRate)}%</dd>
                    <dd className="savings-condition">
                      {conditions.length
                        ? `${conditions.join(', ')}${conditions.length > 1 ? ' 모두' : ''} 채우면`
                        : '우대 조건 없음'}
                    </dd>
                  </div>
                  <div className="savings-fact">
                    <dt>기간</dt>
                    <dd>
                      {term.months
                        ? `${product.terms.map((option) => option.months).join(', ')}개월`
                        : '만기 없음'}
                    </dd>
                  </div>
                  <div className="savings-fact">
                    <dt>가입 금액</dt>
                    <dd>{amountText(product)}</dd>
                  </div>
                </dl>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="empty-state">이 기간의 상품이 없어요. 다른 기간을 골라 주세요.</div>
      )}
      <p className="savings-switch">
        <Link
          to={`/products/${kind === 'deposits' ? 'savings' : 'deposits'}`}
          className="text-button"
        >
          {kind === 'deposits' ? '매달 모으고 싶다면 적금 보기' : '목돈을 맡기고 싶다면 예금 보기'}
          <AppIcon name="chevron" size={14} />
        </Link>
      </p>
    </section>
  )
}
