import { useCallback, useEffect, useRef, useState } from 'react'
import { brand } from '../lib/brand'
import '../styles/mascot.css'

export type MascotPose = 'hero' | 'hello' | 'thinking' | 'reading' | 'inspect' | 'empty'

const POSE_META: Record<MascotPose, { alt: string; hint: string }> = {
  hero: {
    alt: `${brand.mascotName} 마스코트가 통장과 동전을 들고 안내하는 모습`,
    hint: '차곡차곡 함께 배워 봐요!',
  },
  hello: {
    alt: `${brand.mascotName} 마스코트가 동전을 안고 손을 흔들며 인사하는 모습`,
    hint: '반가워요!',
  },
  thinking: {
    alt: `${brand.mascotName} 마스코트가 동전과 통장을 나란히 들고 비교하는 모습`,
    hint: '숫자를 나란히 확인해 볼까요?',
  },
  reading: {
    alt: `${brand.mascotName} 마스코트가 펼쳐진 노트를 차분히 읽는 모습`,
    hint: '기초부터 하나씩 읽어 봐요.',
  },
  inspect: {
    alt: `${brand.mascotName} 마스코트가 돋보기로 동전을 꼼꼼히 살피는 모습`,
    hint: '세부 조건을 꼼꼼히 확인해요.',
  },
  empty: {
    alt: `${brand.mascotName} 마스코트가 빈 동전 지갑 옆에서 머리를 긁적이는 모습`,
    hint: '어라, 여기엔 아무것도 없어요.',
  },
}

/**
 * Interactive lineless sea otter mascot "Haedam (해담)" matched to `/brand/mascot-hero.png`.
 * Design rules: max 1 mascot per screen; never inside numeric calculation tables or rate cells; min 32px.
 */
function HaedamSvg({ pose, acting }: { pose: Exclude<MascotPose, 'hero'>; acting: boolean }) {
  const isHello = pose === 'hello'
  const isThinking = pose === 'thinking'
  const isReading = pose === 'reading'
  const isInspect = pose === 'inspect'
  const isEmpty = pose === 'empty'

  return (
    <svg viewBox="0 0 180 180" width="100%" height="100%" fill="none" className="haedam-svg">
      {/* Paddle tail (behind body, viewer's right) */}
      <g className={`haedam-tail${isEmpty ? ' is-tucked' : ''}`}>
        <path
          d="M110 128 C128 134 148 138 158 144 C164 148 164 156 154 158 C138 161 118 154 102 146 Z"
          fill="var(--haedam-fur)"
        />
        <path
          d="M138 135 C147 138 154 141 158 144 C164 148 164 156 154 158 C148 159 142 159 136 158 C135 150 136 142 138 135 Z"
          fill="var(--haedam-dark)"
        />
        <path
          d="M111 129 C108 135 105 141 103 146"
          stroke="var(--haedam-seam)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>

      <g className="haedam-body">
        {/* Feet */}
        <ellipse cx="66" cy="158" rx="14" ry="7.2" fill="var(--haedam-dark)" />
        <ellipse cx="100" cy="158" rx="14" ry="7.2" fill="var(--haedam-dark)" />

        {/* Torso */}
        <path
          d="M50 112 C48 92 61 84 83 84 C105 84 118 92 116 112 C117 136 109 156 83 156 C57 156 49 136 50 112 Z"
          fill="var(--haedam-fur)"
        />
        {/* Belly patch */}
        <ellipse cx="83" cy="126" rx="22" ry="23" fill="var(--haedam-cream)" />

        {/* Head */}
        <g className={`haedam-head${isEmpty ? ' is-tilted-empty' : ''}`}>
          {/* Low rounded semicircular otter ears */}
          <g className={`haedam-ear-l${isEmpty ? ' is-droop' : ''}`}>
            <ellipse cx="47" cy="40" rx="8.5" ry="9.5" fill="var(--haedam-dark)" />
          </g>
          <g className={`haedam-ear-r${isEmpty ? ' is-droop' : ''}`}>
            <ellipse cx="119" cy="40" rx="8.5" ry="9.5" fill="var(--haedam-dark)" />
          </g>

          {/* Soft broad rounded oval head */}
          <path
            d="M36 62 C36 37 56 26 83 26 C110 26 130 37 130 62 C130 85 112 97 83 97 C54 97 36 85 36 62 Z"
            fill="var(--haedam-fur)"
          />
          {/* Wide smooth muzzle patch */}
          <path
            d="M38 69 C45 62 56 61 68 62 C73 56 93 56 98 62 C110 61 121 62 128 69 C124 87 109 96 83 96 C57 96 42 87 38 69 Z"
            fill="var(--haedam-cream)"
          />

          {/* Soft rose cheeks */}
          <ellipse
            cx="54"
            cy="72"
            rx={acting ? 7.8 : 7}
            ry={acting ? 4.8 : 4.2}
            fill="var(--haedam-cheek)"
          />
          <ellipse
            cx="112"
            cy="72"
            rx={acting ? 7.8 : 7}
            ry={acting ? 4.8 : 4.2}
            fill="var(--haedam-cheek)"
          />

          {/* Eyes */}
          <g className={`haedam-eyes${isThinking ? ' is-scan' : ''}`}>
            {isEmpty && !acting ? (
              <>
                <path
                  d="M57 59 Q62.5 64 68 59"
                  stroke="var(--haedam-ink)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M98 59 Q103.5 64 109 59"
                  stroke="var(--haedam-ink)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </>
            ) : acting && isHello ? (
              <>
                <path
                  d="M57 60 Q62.5 53 68 60"
                  stroke="var(--haedam-ink)"
                  strokeWidth="3.3"
                  strokeLinecap="round"
                />
                <path
                  d="M98 60 Q103.5 53 109 60"
                  stroke="var(--haedam-ink)"
                  strokeWidth="3.3"
                  strokeLinecap="round"
                />
              </>
            ) : isReading ? (
              <>
                <ellipse cx="62.5" cy="60.5" rx="4.2" ry="5.6" fill="var(--haedam-ink)" />
                <ellipse cx="103.5" cy="60.5" rx="4.2" ry="5.6" fill="var(--haedam-ink)" />
              </>
            ) : (
              <>
                <ellipse cx="62.5" cy="57.5" rx="4.3" ry="6.2" fill="var(--haedam-ink)" />
                <ellipse cx="103.5" cy="57.5" rx="4.3" ry="6.2" fill="var(--haedam-ink)" />
              </>
            )}
          </g>

          {/* Rounded triangle nose */}
          <path
            d="M76.5 64.5 C76.5 61.5 89.5 61.5 89.5 64.5 C89.5 67.2 85.8 69.5 83 69.5 C80.2 69.5 76.5 67.2 76.5 64.5 Z"
            fill="var(--haedam-ink)"
          />

          {/* Calm otter mouth */}
          {isThinking || isInspect ? (
            <line
              x1="78"
              y1="75.5"
              x2="88"
              y2="75.5"
              stroke="var(--haedam-ink)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ) : isEmpty ? (
            <path
              d="M77 77 Q83 73.5 89 77"
              stroke="var(--haedam-ink)"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M83 69.5 V73 M74.5 74.5 Q78.5 79.5 83 74 Q87.5 79.5 91.5 74.5"
              stroke="var(--haedam-ink)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Small gentle sweat drop on click for empty state */}
          {isEmpty && acting && (
            <path
              className="haedam-fx-pop"
              d="M124 38 C124 38 129 46 129 49.5 C129 52.3 126.8 54.5 124 54.5 C121.2 54.5 119 52.3 119 49.5 C119 46 124 38 124 38 Z"
              fill="#86c5df"
            />
          )}
        </g>

        {/* Pose-specific props & arms */}
        {isHello && (
          <>
            {/* Waving right arm (viewer's left) */}
            <g className="haedam-wave">
              <path
                d="M52 108 C39 102 32 94 34 86 C36 80 44 82 48 90 C52 98 56 104 58 110 Z"
                fill="var(--haedam-fur)"
              />
            </g>
            {/* Brass coin hugged against belly */}
            <circle cx="96" cy="121" r="14" fill="var(--haedam-coin)" />
            <circle
              cx="96"
              cy="121"
              r="10.2"
              stroke="var(--haedam-coin-rim)"
              strokeWidth="2.2"
              fill="none"
            />
            {/* Left arm hugging coin */}
            <path
              d="M114 106 C116 116 112 126 101 128 C94 129 90 124 94 119 C98 114 107 112 114 106 Z"
              fill="var(--haedam-fur)"
            />
            {acting && (
              <path
                className="haedam-fx-pop"
                d="M36 66 L38 71 L43 73 L38 75 L36 80 L34 75 L29 73 L34 71 Z"
                fill="var(--haedam-coin)"
              />
            )}
          </>
        )}

        {isThinking && (
          <>
            {/* Left hand holding brass coin */}
            <circle cx="48" cy="108" r="12.5" fill="var(--haedam-coin)" />
            <circle
              cx="48"
              cy="108"
              r="8.8"
              stroke="var(--haedam-coin-rim)"
              strokeWidth="2"
              fill="none"
            />
            <ellipse
              cx="53"
              cy="118"
              rx="11"
              ry="7.5"
              transform="rotate(-16 53 118)"
              fill="var(--haedam-fur)"
            />
            {/* Right hand holding teal passbook */}
            <g transform="rotate(8 117 109)">
              <rect x="106" y="95" width="22" height="29" rx="3" fill="var(--haedam-cream)" />
              <rect x="104" y="95" width="21" height="29" rx="3" fill="var(--haedam-teal)" />
              <rect x="104" y="95" width="5" height="29" rx="2" fill="var(--haedam-teal-dark)" />
            </g>
            <ellipse
              cx="111"
              cy="118"
              rx="11"
              ry="7.5"
              transform="rotate(16 111 118)"
              fill="var(--haedam-fur)"
            />
            {acting && (
              <g className="haedam-fx-pop">
                <circle cx="136" cy="28" r="11" fill="var(--haedam-teal)" />
                <text
                  x="136"
                  y="33"
                  textAnchor="middle"
                  fontSize="13.5"
                  fontWeight="800"
                  fill="var(--haedam-cream)"
                >
                  ?
                </text>
              </g>
            )}
          </>
        )}

        {isReading && (
          <g className="haedam-book">
            {/* Open teal notebook with blank cream pages */}
            <path d="M51 106 L83 113 L115 106 V136 L83 143 L51 136 Z" fill="var(--haedam-teal)" />
            <path d="M55 109 L82 115 V139 L55 133 Z" fill="var(--haedam-cream)" />
            <path d="M111 109 L84 115 V139 L111 133 Z" fill="var(--haedam-cream)" />
            <path
              className="haedam-page-flip"
              d="M84 115 L108 110 V134 L84 139 Z"
              fill="var(--haedam-cream)"
              opacity="0.95"
            />
            <rect x="81.6" y="114" width="2.8" height="26" fill="var(--haedam-teal-dark)" />
            {/* Short paws gripping both sides */}
            <ellipse cx="49" cy="122" rx="9" ry="7.5" fill="var(--haedam-fur)" />
            <ellipse cx="117" cy="122" rx="9" ry="7.5" fill="var(--haedam-fur)" />
            {acting && (
              <g className="haedam-fx-pop">
                <circle cx="135" cy="28" r="8.5" fill="var(--haedam-coin)" />
                <rect x="131.5" y="34" width="7" height="4.5" rx="2" fill="var(--haedam-dark)" />
              </g>
            )}
          </g>
        )}

        {isInspect && (
          <>
            {/* Coin held by left arm */}
            <circle cx="67" cy="117" r="13.5" fill="var(--haedam-coin)" />
            <circle
              cx="67"
              cy="117"
              r="9.8"
              stroke="var(--haedam-coin-rim)"
              strokeWidth="2"
              fill="none"
            />
            <ellipse
              cx="53"
              cy="118"
              rx="10"
              ry="7.5"
              transform="rotate(-12 53 118)"
              fill="var(--haedam-fur)"
            />
            {/* Magnifier held by right arm over coin */}
            <g className="haedam-magnifier">
              <line
                x1="91"
                y1="128"
                x2="108"
                y2="145"
                stroke="var(--haedam-dark)"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <circle
                cx="81"
                cy="117"
                r="17"
                fill="var(--haedam-lens)"
                fillOpacity="0.48"
                stroke="var(--haedam-teal-dark)"
                strokeWidth="4.5"
              />
              <circle cx="78" cy="116" r="10.2" fill="var(--haedam-coin)" fillOpacity="0.92" />
              <circle
                cx="78"
                cy="116"
                r="7.4"
                stroke="var(--haedam-coin-rim)"
                strokeWidth="1.8"
                fill="none"
              />
              <ellipse
                cx="111"
                cy="126"
                rx="10"
                ry="8"
                transform="rotate(24 111 126)"
                fill="var(--haedam-fur)"
              />
            </g>
            {acting && (
              <path
                className="haedam-fx-pop"
                d="M134 22 L136.5 29 L143.5 31.5 L136.5 34 L134 41 L131.5 34 L124.5 31.5 L131.5 29 Z"
                fill="var(--haedam-coin)"
              />
            )}
          </>
        )}

        {isEmpty && (
          <>
            {/* One paw scratching side of head */}
            <path
              d="M52 106 C38 96 32 82 34 70 C36 62 45 64 47 72 C49 82 54 94 59 106 Z"
              fill="var(--haedam-fur)"
            />
            {/* Other arm resting relaxed */}
            <ellipse
              cx="112"
              cy="120"
              rx="10.5"
              ry="7.5"
              transform="rotate(25 112 120)"
              fill="var(--haedam-fur)"
            />
            {/* Empty open small teal coin pouch beside feet */}
            <g transform="translate(136 142) scale(0.92)">
              <path
                d="M6 12 C4 2 24 2 22 12 L25 20 C26 24 22 26 14 26 C6 26 2 24 3 20 Z"
                fill="var(--haedam-teal)"
              />
              <ellipse cx="14" cy="9" rx="7.5" ry="3.4" fill="var(--haedam-teal-dark)" />
              <circle cx="11" cy="3.5" r="2.2" fill="var(--haedam-teal-dark)" />
              <circle cx="17" cy="3.5" r="2.2" fill="var(--haedam-teal-dark)" />
            </g>
          </>
        )}
      </g>
    </svg>
  )
}

export default function BrandMascot({
  pose,
  size = 136,
  className = '',
  interactive = true,
  decorative = false,
}: {
  pose: MascotPose
  size?: number
  className?: string
  interactive?: boolean
  decorative?: boolean
}) {
  const [acting, setActing] = useState(false)
  const timerRef = useRef<number | null>(null)
  const meta = POSE_META[pose]

  const trigger = useCallback(() => {
    if (!interactive) return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    setActing(false)
    window.requestAnimationFrame(() => {
      setActing(true)
      timerRef.current = window.setTimeout(() => setActing(false), 950)
    })
  }, [interactive])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  return (
    <span
      className={`brand-mascot is-${pose}${acting ? ' is-acting' : ''}${interactive ? ' is-interactive' : ''}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      onClick={interactive ? trigger : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                trigger()
              }
            }
          : undefined
      }
      role={interactive && !decorative ? 'button' : undefined}
      tabIndex={interactive && !decorative ? 0 : undefined}
      aria-label={decorative ? undefined : `${brand.mascotName} - ${meta.alt}`}
      title={interactive ? meta.hint : undefined}
      aria-hidden={decorative ? true : undefined}
    >
      {pose === 'hero' ? (
        <img
          src="/brand/mascot-hero.png"
          alt={decorative ? '' : meta.alt}
          width={size}
          height={size}
          decoding="sync"
          loading="eager"
          draggable={false}
        />
      ) : (
        <HaedamSvg pose={pose} acting={acting} />
      )}
    </span>
  )
}
