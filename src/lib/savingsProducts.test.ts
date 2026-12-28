import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchSavingsProduct, fetchSavingsProducts, preferentialInfo } from './savingsProducts'

/** Example response of docs/api/bank-products.md 3장. */
const { items, ...info } = {
  catalogVersion: 'SAVINGS_CATALOG_V1',
  simulated: true,
  checkedOn: '2026-12-28',
  items: [
    {
      code: 'SAV_SALARY',
      category: 'SAVINGS',
      name: 'MyBank 월급 적금',
      payment: 'FIXED',
      terms: [{ months: 12, baseRate: '3.000', maxRate: '4.100', simulationCode: null }],
      preferentials: [{ code: 'SALARY_TRANSFER', rate: '0.600' }],
      amount: { basis: 'MONTHLY', min: 10000, max: 500000, unit: 10000 },
      age: null,
    },
  ],
  earlyTermination: [{ minMonths: 0, fixedRate: '0.100', ratioOfContractRate: null }],
}

function respond(body: unknown, status = 200) {
  const fetch = vi.fn().mockImplementation(async () => Response.json(body, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('savings products', () => {
  it('reads the list with an optional category and passes the abort signal', async () => {
    const fetch = respond({ ...info, items })
    const { signal } = new AbortController()
    const list = await fetchSavingsProducts('SAVINGS', signal)
    expect(list.items[0].terms[0].maxRate).toBe('4.100')
    expect(list.earlyTermination[0].fixedRate).toBe('0.100')
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/savings-products?category=SAVINGS',
      expect.objectContaining({ method: 'GET', signal }),
    )
    await fetchSavingsProducts()
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/savings-products', expect.anything())
  })
  it('reads one product and escapes the code taken from the address', async () => {
    const fetch = respond({ ...info, item: items[0] })
    const { signal } = new AbortController()
    expect((await fetchSavingsProduct('SAV_SALARY', signal)).item.name).toBe('MyBank 월급 적금')
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/savings-products/SAV_SALARY',
      expect.objectContaining({ signal }),
    )
    await fetchSavingsProduct('a/b?c')
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/savings-products/a%2Fb%3Fc', expect.anything())
  })
  it('rejects an unknown code with the server error code', async () => {
    respond({ code: 'PRODUCT_NOT_FOUND', message: '상품이 없습니다.' }, 404)
    await expect(fetchSavingsProduct('NOPE')).rejects.toMatchObject({
      code: 'PRODUCT_NOT_FOUND',
      status: 404,
    })
  })
  it('stops when the request is cancelled', async () => {
    respond({ ...info, items })
    const controller = new AbortController()
    controller.abort()
    await expect(fetchSavingsProducts(undefined, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
  it('describes all seven conditions', () => {
    expect(Object.keys(preferentialInfo)).toHaveLength(7)
  })
})
