import { useEffect, useRef, useState } from 'react'
import { request } from '../../lib/api'
import {
  bankErrorMessage,
  bankRange,
  excludedGroups,
  isBankDisabled,
  isLinkMissing,
  isWebUrl,
  needsReconnect,
  returnMessage,
  type BankLink,
  type BankReturn,
  type BankSpending,
} from '../../lib/bankLink'
import { dateTitle, Modal, money } from './shared'

type Busy = 'check' | 'connect' | 'load' | 'unlink'

/** 창이 열려 있는 동안의 연결 상태. 창을 닫으면 요청을 멈춰 늦은 응답이 화면을 바꾸지 못한다. */
export function useBankLink({
  customer,
  returned,
  onLoad,
  onUnlink,
}: {
  customer: boolean
  returned?: BankReturn
  onLoad: (spending: BankSpending) => void
  onUnlink: () => void
}) {
  // undefined는 아직 확인하지 못한 상태, null은 연결이 없는 상태다.
  const [link, setLink] = useState<BankLink | null>()
  const [disabled, setDisabled] = useState(false)
  const [checked, setChecked] = useState(!!returned)
  const [busy, setBusy] = useState<Busy>()
  const [error, setError] = useState(returned ? returnMessage(returned) : '')
  const [notice, setNotice] = useState('')
  const controller = useRef<AbortController>(undefined)

  async function run(kind: Busy, task: (signal: AbortSignal) => Promise<void>) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setBusy(kind)
    setNotice('')
    try {
      await task(signal)
    } catch (cause) {
      if (signal.aborted) return
      if (isBankDisabled(cause)) setDisabled(true)
      if (needsReconnect(cause))
        setLink((current) => current && { ...current, status: 'RECONNECT_REQUIRED' })
      setError(bankErrorMessage(cause))
      if (isLinkMissing(cause)) {
        setLink(null)
        check()
      }
    } finally {
      if (!signal.aborted) {
        setBusy(undefined)
        setChecked(true)
      }
    }
  }
  async function read({ id }: BankLink, signal: AbortSignal) {
    const { from, to } = bankRange()
    const spending = await request<BankSpending>(
      `/bank-links/${encodeURIComponent(id)}/spending?from=${from}&to=${to}`,
      { signal },
    )
    signal.throwIfAborted()
    if (spending.items.some((item) => item.counted)) onLoad(spending)
    else setNotice('불러온 기간에 지출 내역이 없어요. 보던 내역은 그대로예요.')
  }
  function check(load = false) {
    void run('check', async (signal) => {
      const { items } = await request<{ items: BankLink[] }>('/bank-links', { signal })
      signal.throwIfAborted()
      const found = items[0] ?? null
      setLink(found)
      if (!load) return
      if (!found) setError(returnMessage('failed'))
      else if (found.status === 'ACTIVE') {
        setBusy('load')
        await read(found, signal)
      }
    })
  }
  useEffect(() => {
    if (customer) check(returned === 'connected')
    return () => controller.current?.abort()
    // 창을 열 때 한 번만 확인한다.
  }, [])

  return {
    available: !disabled && checked,
    link,
    busy,
    error,
    notice,
    retry() {
      setError('')
      check()
    },
    connect() {
      setError('')
      void run('connect', async (signal) => {
        const { authorizationUrl } = await request<{ authorizationUrl: string }>(
          '/bank-links/authorizations',
          { method: 'POST', signal },
        )
        signal.throwIfAborted()
        if (!isWebUrl(authorizationUrl)) throw new Error('unexpected authorization address')
        window.location.assign(authorizationUrl)
      })
    },
    load() {
      setError('')
      if (link) void run('load', (signal) => read(link, signal))
    },
    unlink() {
      setError('')
      void run('unlink', async (signal) => {
        // 해지는 되돌릴 수 없으므로 창을 닫아도 멈추지 않고 결과를 화면에 반영한다.
        await request<void>(`/bank-links/${encodeURIComponent(link!.id)}`, {
          method: 'DELETE',
        }).catch((cause) => {
          // 이미 없는 연결이면 끊긴 것이다.
          if (!isLinkMissing(cause)) throw cause
        })
        onUnlink()
        signal.throwIfAborted()
        setLink(null)
        setNotice('연결을 끊었어요.')
      })
    },
  }
}

export function BankPanel({ link: state }: { link: ReturnType<typeof useBankLink> }) {
  const { link, busy, error, notice } = state
  const [confirming, setConfirming] = useState(false)
  const reconnect = link?.status === 'RECONNECT_REQUIRED'
  return (
    <>
      <p>
        연습용 가짜 은행에서 최근 넉 달과 이번 달의 계좌 거래, 카드 청구 내역을 읽어요. 모두 가상
        내역이고 서버에 저장하지 않아요. 새로고침하거나 로그아웃하면 화면에서도 지워지고, 연결은
        언제든 끊을 수 있어요.
      </p>
      {link && (
        <p>
          <b>{reconnect ? '다시 연결이 필요해요' : '가짜 은행에 연결돼 있어요'}</b>
        </p>
      )}
      <div role="status" className="bank-status">
        {busy === 'load'
          ? '은행 내역을 불러오고 있어요. 조금 걸릴 수 있어요.'
          : busy === 'check'
            ? '연결 상태를 확인하고 있어요.'
            : notice}
      </div>
      {error && <p role="alert">{error}</p>}
      {link === undefined ? (
        !busy && (
          <button className="mb-primary" onClick={state.retry}>
            다시 확인하기
          </button>
        )
      ) : !link || reconnect ? (
        <button className="mb-primary" disabled={!!busy} onClick={state.connect}>
          {busy === 'connect' ? '은행으로 이동하고 있어요' : link ? '다시 연결' : '연결하기'}
        </button>
      ) : (
        <button className="mb-primary" disabled={!!busy} onClick={state.load}>
          내역 불러오기
        </button>
      )}
      {link && (
        <button className="mb-soft" disabled={!!busy} onClick={() => setConfirming(true)}>
          {busy === 'unlink' ? '연결을 끊고 있어요' : '연결 끊기'}
        </button>
      )}
      {confirming && (
        <Modal title="연결을 끊을까요?" close={() => setConfirming(false)}>
          <p>불러온 은행 내역과 거기에 더한 내역도 화면에서 지워요. 다시 보려면 새로 연결하세요.</p>
          <button
            className="mb-primary"
            onClick={() => {
              setConfirming(false)
              state.unlink()
            }}
          >
            연결 끊기
          </button>
          <button className="mb-soft" onClick={() => setConfirming(false)}>
            취소
          </button>
        </Modal>
      )}
    </>
  )
}

/** 은행 연결만 다루는 창 */
export function BankDialog({
  close,
  onLoad,
  onUnlink,
}: {
  close: () => void
  onLoad: (spending: BankSpending) => void
  onUnlink: () => void
}) {
  const link = useBankLink({ customer: true, onLoad, onUnlink })
  return (
    <Modal title="은행 연결" close={close}>
      <BankPanel link={link} />
    </Modal>
  )
}

export function Excluded({ groups }: { groups: ReturnType<typeof excludedGroups> }) {
  if (!groups.length) return null
  return (
    <section className="mb-panel excluded">
      <h2>지출에서 뺀 내역</h2>
      {groups.map(({ reason, title, note, rows, amount }) => (
        <details key={reason}>
          <summary>
            {title} <span>{rows.length}건</span>
            <b>{money(amount)}</b>
          </summary>
          <p className="mb-note">{note}</p>
          <ul>
            {rows.map((row) => (
              <li key={row.id}>
                <span>
                  {row.description}
                  <small>
                    {dateTitle(row.date)} · {row.direction === 'IN' ? '들어옴' : '나감'}
                  </small>
                </span>
                <b>{money(row.amount)}</b>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
