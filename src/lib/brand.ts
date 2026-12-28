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
  tagline: '모으고, 쓰고, 빌리는 모의 은행',
  /** One-line description used in metadata and the footer. */
  description: '모으고, 쓰고, 빌리는 돈을 한곳에서 살펴보는 모의 은행',
  /** Mascot name — Haedam (해달 + 담다). */
  mascotName: '해담',
} as const
