import { useState, useRef, useEffect } from 'react'
import { exampleCsv, parseExpenses } from '../../lib/expenseCsv'
import { categories, type Expense } from '../../lib/spending'
import { Modal } from './shared'

export type Data = Record<string, Expense[]>
export default function DataSource({
  close,
  replace,
  custom,
  monthKey,
}: {
  close: () => void
  replace: (data?: Data) => void
  custom: boolean
  monthKey: string
}) {
  const [manual, setManual] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  async function read(file: File) {
    if (file.size > 512 * 1024) {
      setError('512KB 이하의 CSV 파일을 선택해 주세요.')
      return
    }
    setLoading(true)
    try {
      const text = await file.text()
      if (active.current) replace(parseExpenses(text))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '파일을 열 수 없어요.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal title="소비 데이터 설정" close={close}>
      <p className="mb-note">
        가상 내역으로 시도해 보세요. 이름이나 계좌번호 등 실제 금융정보는 넣지 마세요. 내역은
        브라우저에서만 처리하고 새로고침하거나 로그인하면 지워져요. 새 내역은 기존 내역을 교체해요.
      </p>
      <div className="segmented">
        {['CSV 가져오기', '금액 직접 입력'].map((s, i) => (
          <button
            key={s}
            disabled={loading}
            aria-pressed={manual === !!i}
            onClick={() => {
              setManual(!!i)
              setError('')
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {manual ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const rows = categories
              .map((category, i) => ({
                category,
                merchant: category + ' 합계',
                day: 1,
                amount: Number(form.get(category)),
                id: 'manual-' + i,
              }))
              .filter((r) => r.amount > 0)
            if (!rows.length) {
              setError('한 항목 이상 금액을 입력해 주세요.')
              return
            }
            const key = String(form.get('month'))
            if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(key)) {
              setError('2000년부터 2099년까지의 월을 선택해 주세요.')
              return
            }
            replace({ [key]: rows })
          }}
        >
          <label>
            소비한 달
            <input
              type="month"
              min="2000-01"
              max="2099-12"
              required
              defaultValue={monthKey}
              name="month"
            />
          </label>
          {categories.map((c) => (
            <label key={c}>
              {c}
              <input
                type="number"
                name={c}
                inputMode="numeric"
                min="0"
                max="100000000"
                placeholder="0"
              />
              원
            </label>
          ))}
          <p className="mb-note">월 합계로 분석해요. 전월 실적은 카드 추천에서 설정하세요.</p>
          <button className="mb-primary">입력한 금액으로 분석하기</button>
        </form>
      ) : (
        <>
          <p>
            날짜, 항목, 카테고리, 금액 순으로 작성한 UTF-8 파일을 선택하세요. 최대 1,000건,
            512KB까지 지원해요.
          </p>
          <p className="mb-note">
            카테고리 · {categories.join(', ')}
            <br />
            지난달까지 포함하면 전월 실적도 계산해요.
          </p>
          <a
            className="mb-soft"
            download="mybank-sample.csv"
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent(exampleCsv)}
          >
            예시 파일 내려받기
          </a>
          <label className="file-pick">
            CSV 파일 선택
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={loading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void read(file)
              }}
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {custom && (
        <button className="mb-reset" onClick={() => replace()}>
          내역 지우고 샘플로 돌아가기
        </button>
      )}
    </Modal>
  )
}
