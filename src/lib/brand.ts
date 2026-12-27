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
  tagline: '은행업 학습·모의 서비스',
  /** One-line description used in metadata and the footer. */
  description: '은행업을 배우고 계산하고 가상 시간으로 예·적금을 운용해 보는 교육용 모의 서비스',
  /** Mascot name — Haedam (해달 + 담다). */
  mascotName: '해담',
} as const
