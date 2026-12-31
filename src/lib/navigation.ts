import type { Role } from '../types'

/**
 * Only return an internal destination; a new customer has no preexisting private records, so
 * registration continues only to the simulation start screen (with any plan prefill), a public
 * spending, savings or product screen, or `/my`.
 * An administrator returns to the product management screen they were sent away from, and staff
 * to the review screen.
 */
export function destinationAfterAuthentication(
  redirect: string | null,
  role: Role,
  registering = false,
) {
  const internal = isInternalPath(redirect) ? redirect : null
  // Every role owns an account page, so returning there after a session expiry is safe.
  if (internal === '/account') return internal
  if (role === 'ADMIN')
    return internal && (isAdminPath(internal) || isStaffPath(internal)) ? internal : '/staff'
  // Staff return to the review screen they were sent away from; customer pages are not theirs.
  if (role !== 'CUSTOMER') return internal && isStaffPath(internal) ? internal : '/staff'
  if (registering) return internal && continuesAfterRegistration(internal) ? internal : '/my'
  if (!internal || internal === '/') return '/my'
  return internal
}

/**
 * Where "staff login" leads: out of this app to the staff authentication server and back to `/login`, signed in, with the same
 * `redirect`. It must be a page load, not a route.
 */
export function staffLoginHref(redirect: string | null) {
  const start = '/api/v1/auth/staff/login/staff-auth'
  return redirect ? `${start}?redirect=${encodeURIComponent(redirect)}` : start
}

/** Sign-in address that comes back to the screen it was opened from. */
export function loginPath({
  pathname,
  search,
  hash,
}: {
  pathname: string
  search: string
  hash: string
}) {
  // The sign-in screen itself keeps the destination it already has.
  const from =
    pathname === '/login' ? new URLSearchParams(search).get('redirect') : pathname + search + hash
  return from && from !== '/' ? `/login?redirect=${encodeURIComponent(from)}` : '/login'
}

function continuesAfterRegistration(path: string) {
  // The browser resolves `..`, so the check runs on the path it would really open.
  const { pathname } = new URL(path, 'http://internal')
  return ['/simulation', '/save', '/spending'].includes(pathname) || isProductsPath(pathname)
}

/** Screens under the 상품 main menu item; card matching is one of the product kinds. */
export function isProductsPath(path: string) {
  return path === '/products' || path.startsWith('/products/') || path === '/cards'
}

export function isStaffPath(path: string) {
  return path === '/staff' || path.startsWith('/staff/')
}

export function isAdminPath(path: string) {
  return path === '/admin' || path.startsWith('/admin/')
}

function isInternalPath(path: string | null): path is string {
  return !!path?.startsWith('/') && !path.startsWith('//') && !/[\\\u0000-\u0020\u007f]/.test(path)
}

export function anchorId(hash: string): string | null {
  try {
    return hash.startsWith('#') ? decodeURIComponent(hash.slice(1)) : null
  } catch {
    return null
  }
}
