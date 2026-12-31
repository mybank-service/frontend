import { useLayoutEffect, useRef, type ReactNode } from 'react'
import AppIcon from '../../components/AppIcon'
import { shiftMonth } from '../../lib/period'
import type { Category, rankCards } from '../../lib/spending'

export type Match = ReturnType<typeof rankCards>[number]
export const dateTitle = (date: string) =>
  Number(date.slice(5, 7)) + '월 ' + Number(date.slice(8)) + '일'
export const money = (v: number) => v.toLocaleString('ko-KR') + '원'
/** 연속한 달이면 "9~11월", 아니면 "9, 11월" */
export const monthTitles = (months: string[]) => {
  const numbers = months.map((month) => Number(month.slice(5)))
  const joined = shiftMonth(months[0], months.length - 1) === months.at(-1)
  return (joined ? numbers[0] + '~' + numbers.at(-1) : numbers.join(', ')) + '월'
}
export const colors: Record<Category, string> = {
  식비: '#0bb397',
  쇼핑: '#6496fa',
  교통: '#ffb647',
  카페: '#ff827a',
  생활: '#a38bec',
  기타: '#b6c4d3',
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // 화면에서 사라지기 전에 닫아야 창을 연 버튼으로 초점이 돌아간다.
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      // 창 위에 연 창은 아래 창이 잠근 스크롤을 건드리지 않는다.
      if (previous !== 'hidden') document.body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="mb-dialog"
      aria-labelledby="mb-title"
      onCancel={(e) => {
        if (e.target === ref.current) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="mb-between">
          <h2 id="mb-title">{title}</h2>
          <button aria-label="닫기" onClick={close}>
            <AppIcon name="close" size={24} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
