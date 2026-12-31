/**
 * The public service name and its descriptions. The service is not a bank, so its name and
 * descriptions must not call it one (Banking Act, Article 14). `index.html` repeats the name and
 * description for search engines; change both together.
 */
export const brand = {
  /** Public service name, shared with the mascot (해달 + 담다). */
  name: '해담',
  /** Short wordmark shown in the header logo. */
  wordmark: '해담',
  /** Short Korean descriptor shown next to the name. */
  tagline: '모으고, 쓰고, 빌리는 돈 연습',
  /** One-line description used in metadata, the footer and the introduction. */
  description: '모으고, 쓰고, 빌리는 돈을 가상 데이터로 연습하는 서비스',
  /** Notice that must stay visible in the footer. */
  notice: '해담은 은행이 아니며 실제 금융거래, 실제 금융상품 추천, 자문을 제공하지 않습니다.',
  /** Mascot name — Haedam (해달 + 담다). */
  mascotName: '해담',
} as const
