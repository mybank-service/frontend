import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ApplicationDecisionPanel from './ApplicationDecisionPanel'
import { automaticReviewNote } from '../lib/reviews'
import type { LoanApplication } from '../types'

const approved = (automatic: boolean): LoanApplication => ({
  id: 'application-1',
  productId: 'product-1',
  productName: '해담 첫걸음 대출',
  policyVersion: 1,
  requestedAmount: 3000000,
  termMonths: 12,
  annualInterestRate: '5.500',
  status: 'APPROVED',
  createdAt: '2026-12-31T01:00:00Z',
  decision: {
    result: 'APPROVED',
    decidedAt: '2026-12-31T01:00:01Z',
    approvedTerms: { amount: 3000000, termMonths: 12, annualInterestRate: '5.500' },
    reasonCode: null,
    reasonMessage: null,
    automatic,
    notice: '교육용 모의 심사입니다.',
  },
})

describe('application decision panel', () => {
  it('says beside the result when the public demo decided by rule', () => {
    const html = renderToStaticMarkup(<ApplicationDecisionPanel application={approved(true)} />)
    expect(html).toContain('공개 데모라 정해진 규칙으로 바로 심사했습니다.')
    expect(html).toContain('실제 은행에서는 직원이 심사합니다.')
    expect(html.indexOf(automaticReviewNote)).toBeLessThan(html.indexOf('확정 금액'))
    expect(html).toContain('교육용 모의 심사입니다.')
  })
  it('leaves the note out when staff decided', () => {
    const html = renderToStaticMarkup(<ApplicationDecisionPanel application={approved(false)} />)
    expect(html).toContain('모의 심사에서 승인되었습니다.')
    expect(html).not.toContain('공개 데모')
  })
})
