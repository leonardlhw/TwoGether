import type { AvatarData } from './avatarLogic'

const INK = '#2d2230'
const LEGS = '#3d3d5c'

function Hair({ a, front }: { a: AvatarData; front: boolean }) {
  const c = a.hairColor
  if (a.hair === 'bald') return null
  if (!front) {
    switch (a.hair) {
      case 'long':
        return <path d="M18 52 Q18 19 50 19 Q82 19 82 52 L85 104 Q50 112 15 104 Z" fill={c} />
      case 'bob':
        return <path d="M17 54 Q17 19 50 19 Q83 19 83 54 L82 80 Q50 86 18 80 Z" fill={c} />
      case 'bun':
        return <circle cx="50" cy="17" r="12" fill={c} />
      case 'ponytail':
        return <path d="M74 34 Q96 40 92 70 Q90 88 82 96 Q86 74 78 56 Z" fill={c} />
      default:
        return null
    }
  }
  switch (a.hair) {
    case 'spiky':
      return <path d="M19 54 L22 30 L31 38 L35 18 L44 31 L50 13 L56 31 L65 18 L69 38 L78 30 L81 54 Q68 38 50 38 Q32 38 19 54 Z" fill={c} />
    case 'curly':
      return (
        <g fill={c}>
          {[
            [23, 44],
            [28, 31],
            [38, 23],
            [50, 20],
            [62, 23],
            [72, 31],
            [77, 44],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="10" />
          ))}
        </g>
      )
    default:
      // A fringe that works for short, long, bob, bun and ponytail.
      return <path d="M19 56 Q17 23 50 21 Q83 23 81 56 Q75 40 63 35 Q57 44 44 38 Q30 40 19 56 Z" fill={c} />
  }
}

function Eyes({ kind, closed }: { kind: string; closed?: boolean }) {
  const stroke = { stroke: INK, strokeWidth: 2.6, fill: 'none', strokeLinecap: 'round' as const }
  if (closed || kind === 'happy') {
    return (
      <g {...stroke}>
        <path d="M34 59 Q39 54 44 59" />
        <path d="M56 59 Q61 54 66 59" />
      </g>
    )
  }
  switch (kind) {
    case 'big':
      return (
        <g>
          {[39, 61].map((x) => (
            <g key={x}>
              <circle cx={x} cy="58" r="6.5" fill="#fff" />
              <circle cx={x} cy="59" r="4" fill={INK} />
              <circle cx={x + 1.5} cy="57" r="1.4" fill="#fff" />
            </g>
          ))}
        </g>
      )
    case 'wink':
      return (
        <g>
          <circle cx="39" cy="58" r="3.6" fill={INK} />
          <path d="M56 59 Q61 54 66 59" {...stroke} />
        </g>
      )
    case 'sleepy':
      return (
        <g {...stroke}>
          <path d="M34 58 Q39 62 44 58" />
          <path d="M56 58 Q61 62 66 58" />
        </g>
      )
    default:
      return (
        <g fill={INK}>
          <circle cx="39" cy="58" r="3.6" />
          <circle cx="61" cy="58" r="3.6" />
        </g>
      )
  }
}

function Mouth({ kind, kiss }: { kind: string; kiss?: boolean }) {
  if (kiss) return <path d="M47 69 Q51 67 50 71 Q51 74 47 73" stroke="#c2185b" strokeWidth="2.6" fill="none" strokeLinecap="round" />
  switch (kind) {
    case 'grin':
      return <path d="M41 67 Q50 81 59 67 Z" fill="#7a2e2e" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    case 'open':
      return <ellipse cx="50" cy="71" rx="4.5" ry="5.5" fill="#7a2e2e" />
    case 'flat':
      return <path d="M44 71 L56 71" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    case 'tongue':
      return (
        <g>
          <path d="M42 68 Q50 76 58 68" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx="52" cy="73.5" rx="3.5" ry="3" fill="#ff7a93" />
        </g>
      )
    default:
      return <path d="M42 68 Q50 76 58 68" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
  }
}

function Extra({ a }: { a: AvatarData }) {
  switch (a.extra) {
    case 'blush':
      return (
        <g fill="#ff8fa3" opacity="0.55">
          <ellipse cx="30" cy="67" rx="5.5" ry="3.2" />
          <ellipse cx="70" cy="67" rx="5.5" ry="3.2" />
        </g>
      )
    case 'glasses':
      return (
        <g stroke={INK} strokeWidth="2" fill="#ffffff33">
          <circle cx="39" cy="58" r="8.5" />
          <circle cx="61" cy="58" r="8.5" />
          <path d="M47.5 58 L52.5 58" />
        </g>
      )
    case 'beard':
      return <path d="M22 60 Q24 94 50 94 Q76 94 78 60 Q72 82 50 82 Q28 82 22 60 Z" fill={a.hairColor} />
    case 'bow':
      return (
        <g transform="translate(70 24) rotate(18)">
          <path d="M0 0 L-11 -7 L-11 7 Z M0 0 L11 -7 L11 7 Z" fill="#ff6f91" />
          <circle r="3.2" fill="#e84a74" />
        </g>
      )
    case 'cap':
      return (
        <g fill={a.outfit === '#ffffff' ? '#e8576b' : a.outfit}>
          <path d="M18 44 Q19 15 50 15 Q81 15 82 44 Z" />
          <rect x="44" y="38" width="44" height="7" rx="3.5" />
        </g>
      )
    case 'earrings':
      return (
        <g fill="#f5c542">
          <circle cx="20" cy="69" r="2.6" />
          <circle cx="80" cy="69" r="2.6" />
        </g>
      )
    default:
      return null
  }
}

/**
 * A little cartoon me. `full` shows the whole figure (arms that move in actions); otherwise just
 * the head, for profile circles. `face` changes the expression during an action.
 */
export function Avatar({ data, full = true, face, className }: { data: AvatarData; full?: boolean; face?: 'kiss' | 'closed'; className?: string }) {
  const head = (
    <g className="av-head">
      <Hair a={data} front={false} />
      <circle cx="20" cy="59" r="6" fill={data.skin} />
      <circle cx="80" cy="59" r="6" fill={data.skin} />
      <circle cx="50" cy="55" r="30" fill={data.skin} />
      <Hair a={data} front />
      <Eyes kind={data.eyes} closed={face === 'closed'} />
      <Mouth kind={data.mouth} kiss={face === 'kiss'} />
      <Extra a={data} />
    </g>
  )
  if (!full) {
    return (
      <svg viewBox="10 8 80 80" className={className ? `avatar-svg head ${className}` : 'avatar-svg head'} aria-hidden>
        {head}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 100 150" className={className ? `avatar-svg ${className}` : 'avatar-svg'} aria-hidden>
      <rect x="38" y="126" width="10" height="20" rx="5" fill={LEGS} />
      <rect x="52" y="126" width="10" height="20" rx="5" fill={LEGS} />
      <g className="av-arm-l">
        <rect x="19" y="94" width="11" height="32" rx="5.5" fill={data.outfit} stroke="#0001" />
        <circle cx="24.5" cy="127" r="5.5" fill={data.skin} />
      </g>
      <g className="av-arm-r">
        <rect x="70" y="94" width="11" height="32" rx="5.5" fill={data.outfit} stroke="#0001" />
        <circle cx="75.5" cy="127" r="5.5" fill={data.skin} />
      </g>
      <rect x="44" y="82" width="12" height="12" fill={data.skin} />
      <rect x="29" y="90" width="42" height="44" rx="15" fill={data.outfit} stroke="#0001" />
      {head}
    </svg>
  )
}
