import { useEffect, useRef, type ReactNode } from 'react'
import AppIcon from '../../components/AppIcon'
import type { Category, rankCards } from '../../lib/spending'

export type Match = ReturnType<typeof rankCards>[number]
export const money = (v: number) => v.toLocaleString('ko-KR') + '원'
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
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="mb-dialog"
      aria-labelledby="mb-title"
      onCancel={close}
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
