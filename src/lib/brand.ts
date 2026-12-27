/**
 * Single source of truth for the temporary MyBank brand identity.
 * Because "Bank" requires legal review under the Banking Act (Article 14) before public launch,
 * updating the service name later only requires editing this module and `index.html`.
 */
export const brand = {
  /** Temporary public service name. */
  name: 'MyBank',
  /** Lower-noise short wordmark shown in the header logo. */
  wordmark: 'MyBank',
  /** Short Korean descriptor shown next to the name or in the utility bar. */
  tagline: '소비 분석과 카드 혜택 비교',
  /** One-line description used in metadata and the footer. */
  description: '소비 습관을 살펴보고 가상 카드의 예상 순혜택을 비교하는 모의 서비스',
  /** Mascot name — Haedam (해달 + 담다). */
  mascotName: '해담',
} as const
