import { useEffect, useRef, useState, type ReactNode } from 'react'
import { latestOnly } from '../../lib/youth'
import { ApiError } from '../../lib/api'

/** 답과 그 답을 낸 입력을 함께 둔다. 입력이 그 뒤에 바뀌었는지 비교하기 위해서다. */
export function useAnswer<Form, Result>() {
  const [requests] = useState(latestOnly)
  const [sent, setSent] = useState<Form | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [answer, setAnswer] = useState<{ form: Form; result: Result } | null>(null)
  useEffect(() => requests.cancel, [requests])
  async function run(form: Form, send: (signal: AbortSignal) => Promise<Result>) {
    setSent(form)
    setError(null)
    const done = await requests.run(send)
    if (!done) return null
    setSent(null)
    if ('error' in done) {
      setError(done.error)
      setAnswer(null)
      return null
    }
    setAnswer({ form, result: done.value })
    return done.value
  }
  const fieldErrors: Record<string, string> = error instanceof ApiError ? error.fieldErrors : {}
  return { sent, error, answer, fieldErrors, run }
}

export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="checkbox-label tool-check">
      <input
        type="checkbox"
        autoComplete="off"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}

/** 답 영역. 첫 줄은 늘 같은 자리에 두어 바뀔 때 화면 낭독기가 읽는다. */
export function AnswerPanel({
  label,
  pending,
  failed,
  stale,
  headline,
  empty,
  children,
}: {
  label: string
  pending: boolean
  failed: boolean
  /** 답을 낸 뒤 입력이 바뀌었다. */
  stale: boolean
  headline: ReactNode
  empty: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const shown = !!headline
  useEffect(() => {
    // 좁은 화면에서는 답이 긴 입력란 아래에 있어 보이지 않을 수 있다.
    if (shown && !pending) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [shown, pending])
  return (
    <section ref={ref} className="tool-result youth-answer" aria-label={label} aria-busy={pending}>
      <div role="status">
        {pending ? (
          <p className="tool-result-status">확인하고 있어요.</p>
        ) : (
          <>
            {stale && shown && (
              <p className="youth-stale">입력이 바뀌었어요. 다시 누르면 새로 계산해요.</p>
            )}
            {headline}
          </>
        )}
      </div>
      {shown ? (
        <div className={pending || stale ? 'tool-result-stale' : undefined}>{children}</div>
      ) : (
        !pending && (
          <div className="empty-state">
            {failed ? '답을 받지 못했어요. 적은 값은 그대로 있어요.' : empty}
          </div>
        )
      )}
    </section>
  )
}
