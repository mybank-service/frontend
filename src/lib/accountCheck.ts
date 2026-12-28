import type { User } from '../types'
import { ApiError, request, resetCsrf } from './api'

/**
 * Another tab shares the session cookie, so it can sign this one out or into another account.
 * Returns the account to show now: the very same object when nothing changed, so no screen redraws.
 */
export async function recheckAccount(
  current: () => User | null,
  signal: AbortSignal,
): Promise<User | null> {
  let found: User
  try {
    found = await request<User>('/auth/me', { signal })
  } catch (cause) {
    // Only a 401 says the session is gone; a failed request says nothing about it.
    return cause instanceof ApiError && cause.status === 401 ? null : current()
  }
  const shown = current()
  if (shown?.id !== found.id) resetCsrf()
  else if (shown.name === found.name && shown.role === found.role && shown.email === found.email)
    return shown
  return found
}

/** The shortest time between two checks, however often the reader switches tabs. */
const checkGap = 3000

/**
 * Calls back when the reader returns to this tab or window. A return within the gap is checked
 * once the gap is over instead of being dropped, because the account may have changed meanwhile.
 */
export function watchReturn(onReturn: () => void) {
  let away = document.hidden || !document.hasFocus()
  let last = -Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  function check() {
    timer = undefined
    // Left again while waiting: the next return checks.
    if (away) return
    last = Date.now()
    onReturn()
  }
  function leave() {
    away = true
  }
  function back() {
    // A tab switch reports both visibility and focus; the first one counts.
    if (!away || document.hidden) return
    away = false
    if (timer !== undefined) return
    const wait = last + checkGap - Date.now()
    if (wait > 0) timer = setTimeout(check, wait)
    else check()
  }
  const visibility = () => (document.hidden ? leave() : back())
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('blur', leave)
  window.addEventListener('focus', back)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('blur', leave)
    window.removeEventListener('focus', back)
  }
}
