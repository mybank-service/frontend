import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import { balances, sampleAccounts, type Account } from '../../lib/accounts'
import { ApiError, request } from '../../lib/api'
import { isBankDisabled, type BankLink } from '../../lib/bankLink'
import { rate } from '../../lib/format'
import { accountRate } from '../../lib/simulationProducts'
import { accountKindLabel, simDate, type Sandbox, type SimAccount } from '../../lib/simulation'
import { samples } from '../../lib/spending'
import { useAuth } from '../../stores/auth'
import { BankDialog } from './BankLink'
import type { useReport } from './Report'
import { dateTitle, money } from './shared'

/** 연결은 있는데 내역을 아직 불러오지 않았는지 알려고 확인한다. 모르면 undefined다. */
function useLinked(enabled: boolean) {
  const [linked, setLinked] = useState<'linked' | 'none' | 'disabled'>()
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    request<{ items: BankLink[] }>('/bank-links', { signal })
      .then(({ items }) => {
        if (!signal.aborted) setLinked(items.length ? 'linked' : 'none')
      })
      .catch((cause) => {
        if (!signal.aborted) setLinked(isBankDisabled(cause) ? 'disabled' : undefined)
      })
    return () => controller.abort()
  }, [enabled])
  return linked
}

function Row({
  name,
  detail,
  balance,
}: {
  name: ReactNode
  detail: string
  balance?: number | null
}) {
  return (
    <li>
      <div>
        <b>{name}</b>
        <small>{detail}</small>
      </div>
      {typeof balance === 'number' ? (
        <strong>{money(balance)}</strong>
      ) : (
        <span>잔액을 받지 못했어요</span>
      )}
    </li>
  )
}

export function AccountList({ sources }: { sources: Account[] }) {
  const accounts = sources.filter((source) => source.type === 'ACCOUNT')
  const cards = sources.filter((source) => source.type === 'CARD')
  const { total, missing } = balances(accounts)
  return (
    <>
      <div role="status">
        {!accounts.length ? (
          <p>연결된 계좌가 없어요.</p>
        ) : total === null ? (
          <p>계좌 잔액을 받지 못해 합계를 내지 못했어요.</p>
        ) : (
          <>
            <p>계좌 {accounts.length - missing}개의 잔액 합계</p>
            <strong className="grand-total">{money(total)}</strong>
            {missing > 0 && (
              <p className="mb-note">잔액을 받지 못한 계좌 {missing}개는 합계에서 뺐어요.</p>
            )}
          </>
        )}
      </div>
      {accounts.length > 0 && (
        <ul className="account-list">
          {accounts.map(({ id, label, institution, maskedNumber, balance }) => (
            <Row
              key={id}
              name={label}
              detail={[institution, maskedNumber].filter(Boolean).join(' · ')}
              balance={balance}
            />
          ))}
        </ul>
      )}
      {cards.length > 0 && (
        <ul className="card-list" aria-label="연결한 카드">
          {cards.map(({ id, label, coveredThrough }) => (
            <li key={id}>
              <b>{label}</b>{' '}
              {coveredThrough ? dateTitle(coveredThrough) + '까지 내역' : '청구 내역 없음'}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** 연결한 은행 계좌와 카드. 홈에서는 샘플과 모의 운용 계좌도 함께 보여 준다. */
export default function Accounts({
  model,
  home = false,
}: {
  model: ReturnType<typeof useReport>
  home?: boolean
}) {
  const { user } = useAuth()
  const customer = user?.role === 'CUSTOMER'
  const { bank } = model
  const [open, setOpen] = useState(false)
  const linked = useLinked(customer && !bank && !open)
  const sample = home && model.data === samples
  const waiting = linked === 'linked'
  return (
    <section className="mb-panel accounts" aria-labelledby="accounts-title">
      <div className="mb-between">
        <h2 id="accounts-title">
          {home ? '내 계좌' : '은행 계좌와 카드'}
          {!bank && sample && <span className="source-tag">샘플</span>}
        </h2>
        {!user ? (
          <Link className="mb-soft" to="/login?redirect=%2Fmy">
            은행 연결하기
          </Link>
        ) : (
          customer &&
          (bank || linked !== 'disabled') && (
            <button className="mb-soft" onClick={() => setOpen(true)}>
              {bank ? '연결 관리' : waiting ? '계좌 불러오기' : '은행 연결하기'}
            </button>
          )
        )}
      </div>
      {bank ? (
        <AccountList sources={bank.sources} />
      ) : (
        <>
          <p className="mb-note">
            {linked === 'disabled'
              ? '지금은 은행 연결을 쓸 수 없어요.'
              : waiting
                ? '연결한 은행이 있어요. 계좌를 불러오면 잔액이 보여요.'
                : '은행을 연결하면 내 계좌와 잔액이 여기에 보여요.'}
            {sample && ' 아래는 가상 계좌예요.'}
          </p>
          {sample && <AccountList sources={sampleAccounts} />}
        </>
      )}
      {home && customer && <SimulationAccounts home />}
      {home && customer && (
        <Link className="mb-more" to="/my">
          내 계좌 모두 보기 <AppIcon name="chevron" size={14} />
        </Link>
      )}
      {open && (
        <BankDialog
          close={() => setOpen(false)}
          onLoad={(spending) => {
            model.loadBank(spending)
            setOpen(false)
          }}
          onUnlink={model.forgetBank}
        />
      )}
    </section>
  )
}

/** 모의 운용 화면과 같은 금리와 설명 */
function rateText(account: SimAccount) {
  const { rate: shown, note } = accountRate(account)
  return ' · 연 ' + rate(shown) + '%' + (note && ' (' + note + ')')
}

type Simulation = 'loading' | 'none' | 'error' | Sandbox

/** 진행 중인 모의 운용의 계좌. 은행 잔액과 합치지 않는다. */
export function SimulationAccounts({ home = false }: { home?: boolean }) {
  const [state, setState] = useState<Simulation>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setState('loading')
    request<Sandbox>('/simulation', { signal })
      .then((sandbox) => {
        if (!signal.aborted) setState(sandbox)
      })
      .catch((cause) => {
        if (signal.aborted) return
        const none = cause instanceof ApiError && cause.code === 'SANDBOX_NOT_FOUND'
        setState(none ? 'none' : 'error')
      })
    return () => controller.abort()
  }, [attempt])
  return (
    <SimulationView state={state} home={home} onRetry={() => setAttempt((value) => value + 1)} />
  )
}

const shownAtHome = 3

export function SimulationView({
  state,
  home,
  onRetry,
}: {
  state: Simulation
  home: boolean
  onRetry: () => void
}) {
  if (home && (state === 'loading' || state === 'none')) return null
  const active =
    typeof state === 'object' ? state.accounts.filter((a) => a.status === 'ACTIVE') : []
  const shown = home ? active.slice(0, shownAtHome) : active
  const body =
    state === 'error' ? (
      <div className="mb-between">
        <p role="alert">모의 운용 계좌를 불러오지 못했어요.</p>
        <button className="mb-soft" onClick={onRetry}>
          다시 불러오기
        </button>
      </div>
    ) : state === 'loading' ? (
      <p role="status">모의 운용 계좌를 불러오고 있어요.</p>
    ) : state === 'none' ? (
      <>
        <p className="mb-note">
          진행 중인 모의 운용이 없어요. 가상 돈으로 예금과 적금을 해 보세요.
        </p>
        <Link className="mb-soft" to="/simulation">
          모의 운용 시작하기
        </Link>
      </>
    ) : (
      <>
        <p className="mb-note">가상 돈이라 은행 잔액과 합치지 않아요.</p>
        <ul className="account-list">
          {shown.map((account) => (
            <Row
              key={account.id}
              name={<Link to={'/simulation/accounts/' + account.id}>{account.name}</Link>}
              detail={
                accountKindLabel(account.kind) +
                rateText(account) +
                (account.maturityDate ? ' · 만기 ' + simDate(account.maturityDate) : '')
              }
              balance={account.balance}
            />
          ))}
        </ul>
        {!home && active.every((account) => account.kind === 'PARKING') && (
          <p className="mb-note">
            아직 가입한 예금이나 적금이 없어요. <Link to="/products">상품 보기</Link>
          </p>
        )}
        {(!home || active.length > shown.length) && (
          <Link className="mb-more" to="/simulation">
            {home
              ? '모의 운용 계좌 ' + (active.length - shown.length) + '개 더 보기'
              : '모의 운용으로'}{' '}
            <AppIcon name="chevron" size={14} />
          </Link>
        )}
      </>
    )
  return home ? (
    <div className="simulation-group">
      <h3>모의 운용</h3>
      {body}
    </div>
  ) : (
    <section className="mb-panel accounts" aria-labelledby="simulation-accounts-title">
      <h2 id="simulation-accounts-title">모의 예·적금</h2>
      {body}
    </section>
  )
}

/** 한 달 동안 들어오고 나간 돈. 모르는 금액은 비워 둔다. */
export function MoneyFlow({
  month,
  income,
  spend,
  note,
  sample,
  children,
}: {
  month: number
  income: number | null
  spend: number
  note: string
  sample: boolean
  /** 달을 고르는 부품 */
  children: ReactNode
}) {
  const unknown = '알 수 없음'
  return (
    <section className="mb-panel money-flow" aria-labelledby="money-flow-title">
      <div className="mb-between">
        <h2 id="money-flow-title">
          {month}월 돈 흐름
          {sample && <span className="source-tag">샘플</span>}
        </h2>
        {children}
      </div>
      <dl>
        <div>
          <dt>들어온 돈</dt>
          <dd>{income === null ? unknown : money(income)}</dd>
        </div>
        <div>
          <dt>나간 돈</dt>
          <dd>{money(spend)}</dd>
        </div>
        <div>
          <dt>남은 돈</dt>
          <dd>{income === null ? unknown : money(income - spend)}</dd>
        </div>
      </dl>
      {note && <p className="mb-note">{note}</p>}
    </section>
  )
}
