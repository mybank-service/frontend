import { describe, expect, it } from 'vitest'
import {
  anchorId,
  destinationAfterAuthentication,
  isProductsPath,
  loginPath,
  staffLoginHref,
} from './navigation'

describe('main menu', () => {
  it('selects 상품 for every product screen and card matching only', () => {
    for (const path of ['/products', '/products/loans', '/products/deposits/a', '/cards'])
      expect(isProductsPath(path), path).toBe(true)
    for (const path of ['/', '/save', '/productsx', '/admin/products'])
      expect(isProductsPath(path), path).toBe(false)
  })
})

describe('sign-in link', () => {
  const link = (address: string) => {
    const { pathname, search, hash } = new URL(address, 'http://localhost')
    return loginPath({ pathname, search, hash })
  }
  const back = (address: string) =>
    destinationAfterAuthentication(
      new URLSearchParams(link(address).split('?')[1]).get('redirect'),
      'CUSTOMER',
    )
  it('comes back to the public screen it was opened from', () => {
    for (const path of [
      '/products/savings/SAV_SALARY?months=24',
      '/products/housing',
      '/products/youth',
      '/save',
      '/spending?category=%EC%8B%9D%EB%B9%84#ledger',
      '/cards',
      '/learn/deposit',
      '/tools/savings',
    ])
      expect(back(path)).toBe(path)
  })
  it('leaves the home screen as before and does not nest the sign-in screen', () => {
    expect(link('/')).toBe('/login')
    expect(link('/login')).toBe('/login')
    expect(link('/login?mode=register&redirect=%2Fsave')).toBe('/login?redirect=%2Fsave')
    expect(back('/login?redirect=https%3A%2F%2Fexample.com')).toBe('/my')
  })
})

describe('authentication destinations', () => {
  it('returns every role to its own account page', () => {
    for (const role of ['CUSTOMER', 'REVIEWER', 'ADMIN'] as const)
      expect(destinationAfterAuthentication('/account', role)).toBe('/account')
  })
  it('preserves an internal customer destination and defaults to the dashboard', () => {
    expect(destinationAfterAuthentication('/products/product-one', 'CUSTOMER')).toBe(
      '/products/product-one',
    )
    for (const path of ['/products', '/products/loans', '/save'])
      expect(destinationAfterAuthentication(path, 'CUSTOMER')).toBe(path)
    expect(destinationAfterAuthentication(null, 'CUSTOMER')).toBe('/my')
    expect(destinationAfterAuthentication('/', 'CUSTOMER')).toBe('/my')
  })
  it('resolves guide anchors without throwing on malformed URL encoding', () => {
    expect(anchorId('#scope')).toBe('scope')
    expect(anchorId('#%EC%95%88%EB%82%B4')).toBe('안내')
    expect(anchorId('#%E0%A4%A')).toBeNull()
    expect(anchorId('scope')).toBeNull()
  })
  it('rejects external URLs and browser-normalized backslash or control-character URLs', () => {
    for (const redirect of [
      'https://example.com',
      '//example.com',
      '/\\example.com',
      '/\n/example.com',
      '/\t/example.com',
    ]) {
      expect(destinationAfterAuthentication(redirect, 'CUSTOMER')).toBe('/my')
    }
  })
  it('routes staff to their workspace and new customers away from another account’s old record', () => {
    expect(destinationAfterAuthentication('/applications/old-record', 'REVIEWER')).toBe('/staff')
    expect(destinationAfterAuthentication('/products', 'ADMIN')).toBe('/staff')
    expect(destinationAfterAuthentication(null, 'ADMIN')).toBe('/staff')
    expect(destinationAfterAuthentication('/applications/old-record', 'CUSTOMER', true)).toBe('/my')
  })
  it('carries the screen staff came from through the staff login', () => {
    expect(staffLoginHref(null)).toBe('/api/v1/auth/staff/login/staff-auth')
    expect(staffLoginHref('/staff/reviews?status=APPLIED&q=a b')).toBe(
      '/api/v1/auth/staff/login/staff-auth?redirect=%2Fstaff%2Freviews%3Fstatus%3DAPPLIED%26q%3Da%20b',
    )
  })
  it('returns staff to the review screen they were sent away from', () => {
    expect(destinationAfterAuthentication('/staff/reviews/app-1', 'REVIEWER')).toBe(
      '/staff/reviews/app-1',
    )
    expect(destinationAfterAuthentication('/staff/reviews?status=APPLIED', 'ADMIN')).toBe(
      '/staff/reviews?status=APPLIED',
    )
    expect(destinationAfterAuthentication('/staffroom', 'REVIEWER')).toBe('/staff')
    expect(destinationAfterAuthentication('//staff/reviews', 'REVIEWER')).toBe('/staff')
  })
  it('lets a new customer continue only to the simulation start screen with its plan prefill', () => {
    expect(
      destinationAfterAuthentication('/simulation?initialCash=15000000', 'CUSTOMER', true),
    ).toBe('/simulation?initialCash=15000000')
    expect(destinationAfterAuthentication('/simulation', 'CUSTOMER', true)).toBe('/simulation')
    expect(destinationAfterAuthentication('/simulation/accounts/old', 'CUSTOMER', true)).toBe('/my')
    expect(destinationAfterAuthentication('/simulationx', 'CUSTOMER', true)).toBe('/my')
  })
  it('returns a new customer to the public screen they came from', () => {
    for (const redirect of [
      '/save',
      '/spending?category=%EC%8B%9D%EB%B9%84#ledger',
      '/cards',
      '/products',
      '/products/savings/SAV_BASIC',
      '/products/housing?from=save',
    ])
      expect(destinationAfterAuthentication(redirect, 'CUSTOMER', true)).toBe(redirect)
    for (const redirect of [
      '/',
      '/loans/old',
      '/applications/old',
      '/strategy/saves/old',
      '/products/../loans/old',
      '/products/%2e%2e/applications/old',
      '/productsx',
      '/savers',
      '//products',
    ])
      expect(destinationAfterAuthentication(redirect, 'CUSTOMER', true)).toBe('/my')
  })
  it('returns an administrator to product management after the session expired there', () => {
    expect(destinationAfterAuthentication('/admin/products/product-one', 'ADMIN')).toBe(
      '/admin/products/product-one',
    )
    expect(destinationAfterAuthentication('/admin/products', 'ADMIN')).toBe('/admin/products')
    // A reviewer keeps the staff guide: product management is not part of the role.
    expect(destinationAfterAuthentication('/admin/products', 'REVIEWER')).toBe('/staff')
    for (const redirect of [
      '/administrator',
      '//admin/products',
      '/admin\\products',
      '/admin/\n',
    ]) {
      expect(destinationAfterAuthentication(redirect, 'ADMIN')).toBe('/staff')
    }
  })
})
