import { useRef, useState } from 'react'
import { cardProgress, merchantGroups } from '../../lib/merchantSort'
import { categories, type Category, type Expense } from '../../lib/spending'
import { dateTitle, Modal, money } from './shared'

/** 분류하지 못한 지출을 가게별로 묶어 한 번에 고친다. */
export default function MerchantSort({
  data,
  fixes,
  onFix,
  outcome,
  close,
}: {
  data: Record<string, Expense[]>
  fixes: ReadonlyMap<string, Category>
  /** 분류가 없으면 고르기 전으로 되돌린다. */
  onFix: (merchant: string, category?: Category) => void
  /** 카드 추천이 어떻게 달라졌는지 */
  outcome: string
  close: () => void
}) {
  const groups = merchantGroups(data, fixes)
  // 고를 때마다 줄이 움직이면 잘못 누르기 쉬워서 처음 순서를 지킨다.
  const [order] = useState(() => groups.map((group) => group.merchant))
  const [last, setLast] = useState<{ merchant: string; before?: Category }>()
  const [message, setMessage] = useState('')
  const rows = useRef(new Map<string, HTMLElement>())
  const finish = useRef<HTMLButtonElement>(null)
  const byName = new Map(groups.map((group) => [group.merchant, group]))
  const left = groups.filter((group) => !group.category)
  const { total, percent } = cardProgress(data)

  function pick(merchant: string, category: Category) {
    const before = byName.get(merchant)!.category
    if (before === category) return
    onFix(merchant, category)
    setLast({ merchant, before })
    setMessage(merchant + ' 가게를 ‘' + category + '’ 분류로 바꿨어요.')
    if (before) return
    const at = order.indexOf(merchant)
    const next = [...order.slice(at + 1), ...order.slice(0, at)].find(
      (name) => !byName.get(name)!.category,
    )
    if (next === undefined) finish.current?.focus()
    else rows.current.get(next)?.focus()
  }
  function undo() {
    if (!last) return
    onFix(last.merchant, last.before)
    setLast(undefined)
    setMessage(last.merchant + ' 가게의 분류를 되돌렸어요.')
    rows.current.get(last.merchant)?.focus()
  }

  return (
    <Modal title="가게별로 분류하기" close={close}>
      <p>불러온 모든 달의 지출이에요. 한 번 누르면 이름이 같은 내역에 모두 적용돼요.</p>
      {order.some((merchant) => merchant.includes('*')) && (
        <p>
          <b>*로 가려진 가게는 이름이 같으면 다른 가게의 내역도 함께 바뀌어요.</b> 줄을 펼쳐 날짜와
          금액을 확인해 보세요.
        </p>
      )}
      <div className="merchant-list">
        {order.map((merchant) => {
          const { category, items, card, account, total } = byName.get(merchant)!
          return (
            <div
              key={merchant}
              ref={(node) => {
                if (node) rows.current.set(merchant, node)
                else rows.current.delete(merchant)
              }}
              role="group"
              aria-label={
                merchant + ', ' + money(total) + ', ' + (category ? category + ' 분류' : '분류 전')
              }
              tabIndex={-1}
            >
              <details>
                <summary>
                  {merchant}{' '}
                  <span>
                    {[card && '카드', account && '계좌'].filter(Boolean).join(', ')}, {items.length}
                    건
                  </span>
                  <b>{money(total)}</b>
                </summary>
                <ul>
                  {items.map((item) => (
                    <li key={item.id}>
                      <span>{dateTitle(item.date)}</span>
                      <b>{money(item.amount)}</b>
                    </li>
                  ))}
                </ul>
              </details>
              <div className="merchant-choices">
                {categories.map((c) => (
                  <button key={c} aria-pressed={category === c} onClick={() => pick(merchant, c)}>
                    {c === '기타' ? '기타가 맞아요' : c}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="merchant-foot">
        {total > 0 && (
          <label>
            카드 지출 {money(total)} 중 {percent}% 분류
            <progress max={100} value={percent} />
          </label>
        )}
        <p role="status">
          {message}{' '}
          {left.length
            ? '남은 가게 ' +
              left.length +
              '곳' +
              (message && total ? ', ' + percent + '% 완료' : '')
            : '모두 분류했어요. ' + outcome}
        </p>
        <div>
          <button className="mb-soft" disabled={!last} onClick={undo}>
            되돌리기
          </button>
          <button className="mb-primary" ref={finish} onClick={close}>
            {left.length ? '닫기' : '마치기'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
