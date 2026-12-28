import { useEffect, useState, type ReactNode } from 'react'
import { ApiError } from '../../../lib/api'
import { latestOnly, type Built, type Errors, type YesNo } from '../../../lib/housing'
import { ChoiceField, fieldId } from '../../tools/parts'

export const yesNo: Record<Exclude<YesNo, ''>, string> = { YES: '예', NO: '아니요' }

/** Holds one calculation with the input it answers, so a changed form can be marked as such. */
export function useAnswer<I, R>(send: (input: I, signal: AbortSignal) => Promise<R>) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [local, setLocal] = useState<Errors>({})
  const [answer, setAnswer] = useState<{ input: I; result: R } | null>(null)
  const [latest] = useState(latestOnly)
  useEffect(() => () => latest.cancel(), [latest])
  async function submit(built: Built<I>) {
    setLocal(built.errors ?? {})
    if (built.errors) return focusFirst(built.errors)
    setPending(true)
    setError(null)
    const { input } = built
    const outcome = await latest.run((signal) => send(input, signal))
    if (!outcome) return
    setPending(false)
    if (outcome.ok) setAnswer({ input, result: outcome.value })
    else setError(outcome.error)
  }
  const server = error instanceof ApiError ? error.fieldErrors : {}
  const errorOf = (path: string) => local[path] ?? server[path] ?? ''
  return { pending, error, answer, submit, errorOf }
}
export type Answer<I, R> = ReturnType<typeof useAnswer<I, R>>

function focusFirst(errors: Errors) {
  const id = fieldId(Object.keys(errors)[0])
  const target = document.getElementById(id) ?? document.getElementsByName(id)[0]
  target?.focus()
}

/** Today in Seoul, only to limit the date picker; the server decides the base date. */
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())

export function DateField({
  path,
  label,
  help,
  value,
  onChange,
  error,
}: {
  path: string
  label: string
  help?: string
  value: string
  onChange: (value: string) => void
  error: string
}) {
  const id = fieldId(path)
  const described = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="bank-application-field tool-field">
      <label htmlFor={id}>
        {label} <i aria-hidden="true">*</i>
      </label>
      <input
        id={id}
        type="date"
        autoComplete="off"
        min="1900-01-01"
        max={today()}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        aria-invalid={!!error}
        aria-describedby={described || undefined}
      />
      {help && (
        <p className="bank-application-help" id={`${id}-help`}>
          {help}
        </p>
      )}
      {error && (
        <p className="bank-application-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

/** A choice that starts unanswered, with an explanation under it. */
export function Question<T extends string>({
  value,
  children,
  ...field
}: {
  name: string
  legend: string
  options: Record<T, string>
  value: T | ''
  onChange: (value: T) => void
  error: string
  children?: ReactNode
}) {
  return (
    <div className="housing-question">
      <ChoiceField {...field} value={value as T} />
      {children}
    </div>
  )
}

/** Always on the page, so a screen reader hears the answer when it arrives. */
export function AnswerStatus({ pending, text }: { pending: boolean; text: string }) {
  return (
    <p className="bank-product-sr-only" role="status">
      {pending ? '' : text}
    </p>
  )
}

export function ChangedNotice() {
  return (
    <p className="housing-changed">
      입력을 바꿨어요. 아래는 바꾸기 전 결과이니 다시 계산해 주세요.
    </p>
  )
}

/** Whether the form no longer asks for what the shown answer was calculated from. */
export const isChanged = <I,>(built: Built<I>, input: I | undefined) =>
  input !== undefined && JSON.stringify(built.input) !== JSON.stringify(input)
