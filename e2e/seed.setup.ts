import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { request, test as setup } from '@playwright/test'
import { stateDir } from './state'

/** The staff accounts of the backend's `local` profile (backend README). */
const staffPassword = 'MyBankDemo123!'

type Json = Record<string, any>

/** One API session. Changing requests get the CSRF header and an idempotency key. */
async function session(baseURL: string) {
  const api = await request.newContext({ baseURL })
  const send = async (method: 'GET' | 'POST', path: string, data?: Json): Promise<Json> => {
    const headers: Record<string, string> = {}
    if (method === 'POST') {
      const csrf = await (await api.get('/api/v1/auth/csrf')).json()
      headers[csrf.headerName] = csrf.token
      headers['Idempotency-Key'] = randomUUID()
    }
    const response = await api.fetch(`/api/v1${path}`, { method, headers, data })
    if (!response.ok())
      throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`)
    return response.status() === 204 ? {} : response.json()
  }
  return { send, keep: (name: string) => api.storageState({ path: `${stateDir}/${name}.json` }) }
}

/**
 * A new customer with every kind of record the screens show, and the ids their addresses need.
 * Everything is fictitious and goes through the same API the screens use.
 */
setup('seed', async ({ baseURL }) => {
  mkdirSync(stateDir, { recursive: true })
  // Staff first: without the local profile's accounts the seed stops before it creates anything.
  const staff = async (role: 'reviewer' | 'admin') => {
    const signedIn = await session(baseURL!)
    await signedIn.send('POST', '/auth/login', {
      email: `${role}@mybank.local`,
      password: staffPassword,
    })
    return signedIn
  }
  const reviewer = await staff('reviewer')
  const admin = await staff('admin')

  const customer = await session(baseURL!)
  const legal = await customer.send('GET', '/legal/documents')
  await customer.send('POST', '/auth/register', {
    email: `sweep-${Date.now()}@example.com`,
    // Nobody signs in as this customer again; the saved session is all the sweep uses.
    password: `Sweep-${randomUUID()}`,
    name: '훑기 가상 고객',
    ageConfirmed: true,
    agreements: legal.items
      .filter((doc: Json) => doc.requiredForSignup)
      .map((doc: Json) => ({ code: doc.code, version: doc.version })),
  })

  const plan = {
    monthlyIncome: 3_200_000,
    monthlyExpense: 2_100_000,
    liquidAssets: 4_000_000,
    goals: [{ name: '여행', targetAmount: 3_000_000, months: 12 }],
    loans: [{ name: '학자금', balance: 5_000_000, annualRate: 4.5 }],
  }
  const save = await customer.send('POST', '/strategy/saves', { name: '지금 계획', input: plan })
  const otherSave = await customer.send('POST', '/strategy/saves', {
    name: '지출을 줄인 계획',
    input: { ...plan, monthlyExpense: 1_800_000 },
  })

  // A closed sandbox for the history screens, then an active one for the simulation screens.
  const sandbox = async () => {
    await customer.send('POST', '/simulation', {
      initialCash: 5_000_000,
      monthlyIncome: 3_000_000,
      payday: 25,
    })
    await customer.send('POST', '/simulation/accounts', { productCode: 'TD_12', amount: 1_000_000 })
    await customer.send('POST', '/simulation/accounts', { productCode: 'IS_12', amount: 300_000 })
    return (await customer.send('POST', '/simulation/advance', { unit: 'MONTH', count: 2 })).sandbox
  }
  const closed = await sandbox()
  await customer.send('POST', '/simulation/close')
  const active = await sandbox()

  // One loan that went all the way to execution, one rejected application and one that waits for a
  // review. A backend with the public demo's automatic review on has decided all three by itself;
  // otherwise staff decide the first two.
  const products = (await customer.send('GET', '/loan-products')).items
  const apply = (annualIncome: number) =>
    customer.send('POST', '/loan-applications', {
      productId: products[0].id,
      requestedAmount: 3_000_000,
      termMonths: 12,
      annualIncome,
    })
  const decide = async (id: string, decision: 'approve' | 'reject', data?: Json) => {
    if ((await customer.send('GET', `/loan-applications/${id}`)).decision) return
    await reviewer.send('POST', `/reviews/${id}/start`)
    await reviewer.send('POST', `/reviews/${id}/${decision}`, data)
  }
  const executed = await apply(40_000_000)
  await decide(executed.id, 'approve')
  const draft = await customer.send('GET', `/loan-applications/${executed.id}/agreement-draft`)
  await customer.send('POST', `/loan-applications/${executed.id}/agreement`, {
    explanationVersion: draft.explanation.version,
    acknowledgements: draft.requiredAcknowledgements.map((item: Json) => item.code),
  })
  const loan = await customer.send('POST', `/loan-applications/${executed.id}/execution`)
  // No income never meets the rule.
  const rejected = await apply(0)
  await decide(rejected.id, 'reject', { reasonCode: 'DSR_LIMIT_EXCEEDED' })
  const waiting = await apply(40_000_000)

  const savings = (await customer.send('GET', '/savings-products')).items
  const concepts = (await customer.send('GET', '/learning/concepts')).items
  const ids = {
    saveId: save.id,
    otherSaveId: otherSave.id,
    simAccountId: active.accounts.find((account: Json) => account.kind === 'TIME_DEPOSIT').id,
    closedSandboxId: closed.id,
    applicationId: waiting.id,
    decidedApplicationId: executed.id,
    rejectedApplicationId: rejected.id,
    loanId: loan.id,
    productId: products[0].id,
    depositCode: savings.find((item: Json) => item.category === 'DEPOSIT').code,
    savingsCode: savings.find((item: Json) => item.category === 'SAVINGS').code,
    conceptSlug: concepts[0].slug,
  }
  writeFileSync(`${stateDir}/ids.json`, JSON.stringify(ids, null, 2))
  await customer.keep('customer')
  await reviewer.keep('reviewer')
  await admin.keep('admin')
})
