import { Link } from 'react-router-dom'
import { useState } from 'react'
import AppIcon from '../../components/AppIcon'
import { Modal, money, type Match } from './shared'

function Plastic({ id }: { id: string }) {
  return (
    <span className={'plastic ' + id} aria-hidden="true">
      <svg viewBox="0 0 120 74" fill="none">
        <circle cx="109" cy="75" r="62" fill="white" opacity=".17" />
        <circle cx="110" cy="77" r="47" fill="white" opacity=".17" />
        <circle cx="110" cy="77" r="32" fill="white" opacity=".17" />
        <text x="10" y="17" fontSize="9" fontWeight="750" fill="white">
          MyBank
        </text>
        <rect x="11" y="31" width="17" height="13" rx="3" fill="#f6d797" />
        <path d="M11 35h5v5h-5m17 0h-5v-5h5m-12 0v-4m7 9v4" stroke="#b7935b" strokeWidth=".7" />
        <circle cx="96" cy="59" r="6" fill="#fff" opacity=".73" />
        <circle cx="104" cy="59" r="6" fill="#fff" opacity=".65" />
      </svg>
    </span>
  )
}
function rates({ card }: Match) {
  return card.id === 'black'
    ? '모든 항목 1.5%'
    : Object.entries(card.rates)
        .map(([name, v]) => name + ' ' + v + '%')
        .join(' · ')
}
function Details({ item, close }: { item: Match; close: () => void }) {
  const { card, benefits, net, eligible, gross } = item
  return (
    <Modal title="예상 혜택 계산" close={close}>
      <div className="card-info">
        <Plastic id={card.id} />
        <div>
          <b>{card.name}</b>
          <p>가상 카드 · 연회비 {money(card.annualFee)}</p>
        </div>
      </div>
      <p className="mb-note">
        {eligible ? '전월 실적 충족' : '실적 미충족 · 아래 금액은 조건 충족 시 예시'} (기준{' '}
        {money(card.minimum)})
      </p>
      <dl className="calculation">
        {Object.entries(benefits).map(([cat, value]) => (
          <div key={cat}>
            <dt>
              {cat} {card.rates[cat as keyof typeof benefits]}% 할인
            </dt>
            <dd>{money(value!)}</dd>
          </div>
        ))}
        <div>
          <dt>월 한도 {money(card.cap)} 적용 후</dt>
          <dd>{money(gross)}</dd>
        </div>
        <div>
          <dt>연회비 월 환산</dt>
          <dd>−{money(Math.ceil(card.annualFee / 12))}</dd>
        </div>
        <div>
          <dt>{eligible ? '예상 순혜택' : '조건 충족 시 순혜택'}</dt>
          <dd>{money(net)}</dd>
        </div>
      </dl>
      <p className="mb-note">
        각 항목의 할인액은 원 미만을 버리고, 연회비를 12로 나눈 금액은 원 단위로 올려요. 입력한 지출
        전부를 한 카드로 결제했다고 가정해요.
      </p>
    </Modal>
  )
}
export function Pick({ first, month }: { first: Match; month: number }) {
  const [open, setOpen] = useState(false)
  const positive = first.eligible && first.net > 0
  return (
    <section className="mb-panel pick">
      <div className="pick-art" aria-hidden="true">
        <i />
        <i />
        <i />
        <img src="/brand/mascot-hero.png" alt="" />
      </div>
      <h2>
        <AppIcon name="sparkle" size={18} />
        해담의 카드 추천
      </h2>
      <div className="pitch">
        {positive ? (
          <>
            {month}월 소비 패턴이면
            <br />
            <em>{money(first.net)}</em> 절약 예상
          </>
        ) : (
          <>
            {first.eligible ? month + '월 소비에는' : '전월 실적을 채운'}
            <br />
            {first.eligible ? '추천 카드가 없어요' : '카드가 없어요'}
          </>
        )}
      </div>
      <p>
        {positive
          ? '연회비를 월 단위로 뺀 금액이에요'
          : first.eligible
            ? '연회비를 빼면 혜택이 없어요'
            : '카드 추천에서 실적을 입력해 보세요'}
      </p>
      {positive ? (
        <button className="featured" onClick={() => setOpen(true)}>
          <Plastic id={first.card.id} />
          <span>
            <b>{first.card.name}</b>
            <small>{rates(first)} 할인</small>
          </span>
          <AppIcon name="chevron" size={17} />
        </button>
      ) : (
        <div className="featured no-pick">카드별 할인 조건과 전월 실적 기준을 비교해 보세요.</div>
      )}
      <Link className="mb-primary" to="/cards">
        가상 카드 혜택 비교하기
        <AppIcon name="arrow" size={18} />
      </Link>
      {open && <Details item={first} close={() => setOpen(false)} />}
    </section>
  )
}
export function Cards({
  items,
  prior,
  actual,
  onChange,
}: {
  items: Match[]
  prior: number
  actual?: number
  onChange: (amount?: number) => void
}) {
  const [selected, setSelected] = useState<Match>()
  return (
    <>
      <section className="mb-panel criteria">
        <div>
          <h2>전월 실적 설정</h2>
          <p className="mb-note">
            {actual === undefined
              ? '지난달 내역이 없어 0원부터 시작해요.'
              : '지난달 총 지출은 ' + money(actual) + '이에요.'}{' '}
            가정할 금액을 바꿔 보세요.
          </p>
        </div>
        <div>
          <label>
            <input
              aria-label="전월 실적"
              inputMode="numeric"
              value={prior.toLocaleString('ko-KR')}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const s = e.target.value.replaceAll(',', '')
                if (/^\d{0,12}$/.test(s)) onChange(Number(s))
              }}
            />
            원
          </label>
          <button className="mb-soft" onClick={() => onChange()}>
            초기화
          </button>
        </div>
      </section>
      <section className="mb-panel compare-cards">
        <h2>가상 카드별 예상 순혜택</h2>
        <p className="mb-note">
          선택한 달의 지출을 한 카드에 모았다고 가정해요. 실적을 채운 카드부터 월 할인액에서 연회비
          월 환산액을 뺀 순서로 보여드려요.
        </p>
        {items.map((item, i) => (
          <button className="match-row" key={item.card.id} onClick={() => setSelected(item)}>
            <Plastic id={item.card.id} />
            <span>
              <b>{item.card.name}</b>
              {i === 0 && item.eligible && item.net > 0 && <small>추천</small>}
              <span>{rates(item)} 할인</span>
            </span>
            <span>
              전월 {money(item.card.minimum)} 이상<span>월 최대 {money(item.card.cap)} 할인</span>
            </span>
            <strong className={item.eligible && item.net > 0 ? '' : 'muted'}>
              {item.eligible ? money(item.net) : '실적 미달'}
            </strong>
            <AppIcon name="chevron" size={18} />
          </button>
        ))}
      </section>
      {selected && <Details item={selected} close={() => setSelected(undefined)} />}
    </>
  )
}
