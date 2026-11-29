import { useId } from 'react'
import type { AvatarData } from './avatarLogic'

/** Lighter (amount > 0) or darker (amount < 0) version of a #rrggbb colour. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))
  const r = mix((n >> 16) & 255)
  const g = mix((n >> 8) & 255)
  const b = mix(n & 255)
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
}

const LINE = '#3a2630'
const MOUTH = '#8a2f3a'
const PANTS = '#4a5a8c'

/** Eye centres. */
const EYES_AT = [38, 62] as const
const EYE_Y = 59

function Eye({ cx, kind, ids }: { cx: number; kind: string; ids: Ids }) {
  const big = kind === 'big'
  if (kind === 'dot') {
    // Small round chibi eyes.
    return (
      <g>
        <ellipse cx={cx} cy={EYE_Y} rx="4.4" ry="5.2" fill={`url(#${ids.iris})`} />
        <circle cx={cx - 1.4} cy={EYE_Y - 2} r="1.7" fill="#fff" />
        <circle cx={cx + 1.6} cy={EYE_Y + 2} r="0.8" fill="#fff" />
      </g>
    )
  }
  const rx = big ? 7.8 : 6.8
  const ry = big ? 9.4 : 8.2
  return (
    <g>
      <ellipse cx={cx} cy={EYE_Y} rx={rx} ry={ry} fill="#fff" />
      <ellipse cx={cx} cy={EYE_Y + 0.8} rx={rx - 1.6} ry={ry - 1.4} fill={`url(#${ids.iris})`} />
      <ellipse cx={cx} cy={EYE_Y + 1.2} rx={rx - 4} ry={ry - 4.4} fill="#120a08" />
      <circle cx={cx - 2.2} cy={EYE_Y - 3} r={big ? 2.6 : 2.2} fill="#fff" />
      <circle cx={cx + 2.4} cy={EYE_Y + 3} r="1.1" fill="#fff" opacity="0.9" />
      {/* lashes along the top */}
      <path d={`M${cx - rx - 0.6} ${EYE_Y - 2} Q${cx} ${EYE_Y - ry - 4} ${cx + rx + 0.6} ${EYE_Y - 2}`} stroke={LINE} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {kind === 'sleepy' && <path d={`M${cx - rx - 1} ${EYE_Y - 1} Q${cx} ${EYE_Y - ry - 5} ${cx + rx + 1} ${EYE_Y - 1} Z`} fill={`url(#${ids.skin})`} />}
      {kind === 'sleepy' && <path d={`M${cx - rx} ${EYE_Y - 1} L${cx + rx} ${EYE_Y - 1}`} stroke={LINE} strokeWidth="2.2" strokeLinecap="round" />}
    </g>
  )
}

function ClosedEye({ cx }: { cx: number }) {
  return <path d={`M${cx - 6.5} ${EYE_Y + 1} Q${cx} ${EYE_Y - 6.5} ${cx + 6.5} ${EYE_Y + 1}`} stroke={LINE} strokeWidth="2.8" fill="none" strokeLinecap="round" />
}

function Eyes({ kind, closed, ids }: { kind: string; closed?: boolean; ids: Ids }) {
  if (closed || kind === 'happy') {
    return (
      <g>
        <ClosedEye cx={EYES_AT[0]} />
        <ClosedEye cx={EYES_AT[1]} />
      </g>
    )
  }
  if (kind === 'wink') {
    return (
      <g>
        <Eye cx={EYES_AT[0]} kind="normal" ids={ids} />
        <ClosedEye cx={EYES_AT[1]} />
      </g>
    )
  }
  return (
    <g>
      <Eye cx={EYES_AT[0]} kind={kind} ids={ids} />
      <Eye cx={EYES_AT[1]} kind={kind} ids={ids} />
    </g>
  )
}

function Mouth({ kind, kiss }: { kind: string; kiss?: boolean }) {
  if (kiss) return <path d="M47.5 73 Q52.5 71.5 51 75 Q53 78.5 47.5 77.5" stroke="#d81b60" strokeWidth="2.4" fill="none" strokeLinecap="round" />
  switch (kind) {
    case 'grin':
      return (
        <g>
          <path d="M43.5 72.5 Q50 83 56.5 72.5 Z" fill={MOUTH} />
          <ellipse cx="50" cy="78" rx="3.2" ry="1.9" fill="#ff8fa3" />
        </g>
      )
    case 'open':
      return (
        <g>
          <ellipse cx="50" cy="75.5" rx="3.4" ry="4" fill={MOUTH} />
          <ellipse cx="50" cy="77.6" rx="2.2" ry="1.4" fill="#ff8fa3" />
        </g>
      )
    case 'flat':
      return <path d="M46.5 75 Q50 76.2 53.5 75" stroke={MOUTH} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    case 'tongue':
      return (
        <g>
          <path d="M45 73.5 Q50 78.5 55 73.5" stroke={MOUTH} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M50.5 75.5 Q53.5 75 53.8 77.6 Q53 80 51 78.6 Z" fill="#ff7a93" />
        </g>
      )
    default:
      return <path d="M45.5 73.5 Q50 78.5 54.5 73.5" stroke={MOUTH} strokeWidth="2.2" fill="none" strokeLinecap="round" />
  }
}

function HairBack({ a, ids }: { a: AvatarData; ids: Ids }) {
  const fill = `url(#${ids.hair})`
  switch (a.hair) {
    case 'long':
      return <path d="M13 52 Q12 11 50 11 Q88 11 87 52 L89 106 Q78 116 50 114 Q22 116 11 106 Z" fill={fill} />
    case 'bob':
      return <path d="M12 54 Q12 11 50 11 Q88 11 88 54 L87 82 Q82 90 72 87 L28 87 Q18 90 13 82 Z" fill={fill} />
    case 'bun':
      return (
        <g>
          <circle cx="50" cy="11" r="13" fill={fill} />
          <circle cx="45" cy="7" r="4" fill="#fff" opacity="0.25" />
        </g>
      )
    case 'ponytail':
      return <path d="M76 28 Q100 34 97 70 Q95 94 83 102 Q88 78 79 58 Z" fill={fill} />
    default:
      return null
  }
}

function HairFront({ a, ids }: { a: AvatarData; ids: Ids }) {
  const fill = `url(#${ids.hair})`
  if (a.hair === 'bald') return null
  if (a.hair === 'spiky') {
    return <path d="M14 58 L17 28 L27 36 L31 13 L42 29 L50 6 L58 29 L69 13 L73 36 L83 28 L86 58 Q74 38 50 38 Q26 38 14 58 Z" fill={fill} />
  }
  if (a.hair === 'curly') {
    return (
      <g fill={fill}>
        {[
          [19, 48],
          [22, 33],
          [32, 22],
          [44, 16],
          [56, 16],
          [68, 22],
          [78, 33],
          [81, 48],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="11.5" />
        ))}
      </g>
    )
  }
  // Soft side-swept bangs (short, long, bob, bun, ponytail).
  return <path d="M14 58 Q10 13 50 13 Q90 13 86 58 Q82 38 68 31 Q62 43 47 36 Q38 45 25 40 Q18 47 14 58 Z" fill={fill} />
}

function Extra({ a, ids }: { a: AvatarData; ids: Ids }) {
  switch (a.extra) {
    case 'glasses':
      return (
        <g stroke="#3a2a2a" strokeWidth="2" fill="#ffffff26">
          <circle cx={EYES_AT[0]} cy={EYE_Y} r="10" />
          <circle cx={EYES_AT[1]} cy={EYE_Y} r="10" />
          <path d="M48 58 Q50 56 52 58" fill="none" />
        </g>
      )
    case 'beard':
      return <path d="M19 66 Q21 99 50 99 Q79 99 81 66 Q73 87 50 87 Q27 87 19 66 Z" fill={`url(#${ids.hair})`} />
    case 'bow':
      return (
        <g transform="translate(74 22) rotate(16)">
          <path d="M0 0 Q-9 -11 -15 -6 Q-17 2 -14 8 Q-8 10 0 0 Z M0 0 Q9 -11 15 -6 Q17 2 14 8 Q8 10 0 0 Z" fill="url(#bowGrad)" />
          <ellipse rx="4" ry="3.6" fill="#e2456f" />
          <ellipse cx="-9" cy="-3" rx="3" ry="1.6" fill="#fff" opacity="0.45" />
          <defs>
            <linearGradient id="bowGrad" x1="0" y1="-10" x2="0" y2="10" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#ff9ab5" />
              <stop offset="1" stopColor="#f0557f" />
            </linearGradient>
          </defs>
        </g>
      )
    case 'cap': {
      const c = a.outfit === '#ffffff' ? '#e8576b' : a.outfit
      return (
        <g>
          <path d="M13 46 Q14 8 50 8 Q86 8 87 46 Z" fill={c} />
          <path d="M13 46 Q14 8 50 8 Q86 8 87 46 Z" fill="url(#capShine)" />
          <path d="M50 40 Q74 36 95 44 Q92 50 80 50 L50 47 Z" fill={shade(c, -0.2)} />
          <circle cx="50" cy="9" r="3" fill={shade(c, -0.25)} />
          <defs>
            <radialGradient id="capShine" cx="0.35" cy="0.25" r="0.7">
              <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
          </defs>
        </g>
      )
    }
    case 'earrings':
      return (
        <g>
          {[16, 84].map((x) => (
            <g key={x}>
              <circle cx={x} cy="73" r="3" fill="#f2c14e" />
              <circle cx={x - 1} cy="72" r="1" fill="#fff" opacity="0.8" />
            </g>
          ))}
        </g>
      )
    default:
      return null
  }
}

type Ids = { skin: string; hair: string; iris: string; outfit: string; pants: string; shine: string }

/**
 * A cute, softly shaded chibi of me (big head, glossy eyes, rosy cheeks). `full` shows the whole
 * figure, whose arms move in actions; otherwise just the head, for profile circles. `face`
 * changes the expression during an action.
 */
export function Avatar({ data, full = true, face, className }: { data: AvatarData; full?: boolean; face?: 'kiss' | 'closed'; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const ids: Ids = { skin: `sk${uid}`, hair: `hr${uid}`, iris: `ir${uid}`, outfit: `of${uid}`, pants: `pt${uid}`, shine: `sh${uid}` }
  const blush = data.extra === 'blush' ? 0.65 : 0.35

  const defs = (
    <defs>
      <radialGradient id={ids.skin} cx="0.38" cy="0.32" r="0.75">
        <stop offset="0" stopColor={shade(data.skin, 0.35)} />
        <stop offset="0.6" stopColor={data.skin} />
        <stop offset="1" stopColor={shade(data.skin, -0.14)} />
      </radialGradient>
      <linearGradient id={ids.hair} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={shade(data.hairColor, 0.28)} />
        <stop offset="0.55" stopColor={data.hairColor} />
        <stop offset="1" stopColor={shade(data.hairColor, -0.3)} />
      </linearGradient>
      <linearGradient id={ids.iris} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1c110c" />
        <stop offset="0.65" stopColor="#4a2e22" />
        <stop offset="1" stopColor="#8a5a40" />
      </linearGradient>
      <linearGradient id={ids.outfit} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={shade(data.outfit, 0.3)} />
        <stop offset="1" stopColor={shade(data.outfit, -0.18)} />
      </linearGradient>
      <linearGradient id={ids.pants} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={shade(PANTS, 0.15)} />
        <stop offset="1" stopColor={shade(PANTS, -0.2)} />
      </linearGradient>
      <radialGradient id={ids.shine} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
    </defs>
  )

  const head = (
    <g className="av-head">
      {!full && <HairBack a={data} ids={ids} />}
      {/* ears */}
      <circle cx="16" cy="61" r="6.5" fill={`url(#${ids.skin})`} />
      <circle cx="84" cy="61" r="6.5" fill={`url(#${ids.skin})`} />
      <circle cx="16.5" cy="61" r="3" fill={shade(data.skin, -0.12)} />
      <circle cx="83.5" cy="61" r="3" fill={shade(data.skin, -0.12)} />
      {/* face */}
      <ellipse cx="50" cy="54" rx="34.5" ry="33" fill={`url(#${ids.skin})`} />
      <HairFront a={data} ids={ids} />
      {data.hair !== 'bald' && <path d="M27 24 Q42 14 61 18" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.4" />}
      {data.hair !== 'bald' && data.hair !== 'curly' && (
        <g stroke={shade(data.hairColor, -0.1)} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85">
          <path d="M32 46 Q38 43 44 46" />
          <path d="M56 46 Q62 43 68 46" />
        </g>
      )}
      <Eyes kind={data.eyes} closed={face === 'closed'} ids={ids} />
      {/* cheeks and a tiny nose */}
      <ellipse cx="29" cy="70" rx="6.5" ry="3.8" fill="#ff8fa3" opacity={blush} />
      <ellipse cx="71" cy="70" rx="6.5" ry="3.8" fill="#ff8fa3" opacity={blush} />
      <ellipse cx="50" cy="67.5" rx="1.8" ry="1.2" fill={shade(data.skin, -0.25)} opacity="0.7" />
      <Mouth kind={data.mouth} kiss={face === 'kiss'} />
      <Extra a={data} ids={ids} />
    </g>
  )

  if (!full) {
    return (
      <svg viewBox="11 4 78 86" className={className ? `avatar-svg head ${className}` : 'avatar-svg head'} aria-hidden>
        {defs}
        {head}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 100 150" className={className ? `avatar-svg ${className}` : 'avatar-svg'} aria-hidden>
      {defs}
      {/* long hair hangs behind the body (moves with the head) */}
      <g className="av-head">
        <HairBack a={data} ids={ids} />
      </g>
      {/* legs and shoes */}
      <rect x="38.5" y="122" width="10" height="17" rx="4.5" fill={`url(#${ids.pants})`} />
      <rect x="51.5" y="122" width="10" height="17" rx="4.5" fill={`url(#${ids.pants})`} />
      <ellipse cx="43" cy="141" rx="7.5" ry="4.6" fill="#fdfdfd" stroke="#0002" />
      <ellipse cx="57" cy="141" rx="7.5" ry="4.6" fill="#fdfdfd" stroke="#0002" />
      <ellipse cx="41" cy="139.6" rx="3" ry="1.3" fill="#fff" />
      <ellipse cx="55" cy="139.6" rx="3" ry="1.3" fill="#fff" />
      {/* arms (they move in actions) */}
      <g className="av-arm-l">
        <rect x="24.5" y="93" width="12" height="26" rx="6" fill={`url(#${ids.outfit})`} />
        <circle cx="30.5" cy="120" r="5.6" fill={`url(#${ids.skin})`} />
      </g>
      <g className="av-arm-r">
        <rect x="63.5" y="93" width="12" height="26" rx="6" fill={`url(#${ids.outfit})`} />
        <circle cx="69.5" cy="120" r="5.6" fill={`url(#${ids.skin})`} />
      </g>
      {/* body */}
      <rect x="45" y="82" width="10" height="10" fill={shade(data.skin, -0.1)} />
      <path d="M33 96 Q33 87 43 87 L57 87 Q67 87 67 96 L69 121 Q69 127 63 127 L37 127 Q31 127 31 121 Z" fill={`url(#${ids.outfit})`} />
      <path d="M43 87 Q50 94 57 87" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" />
      <ellipse cx="42" cy="100" rx="6" ry="9" fill={`url(#${ids.shine})`} />
      {head}
    </svg>
  )
}
