import { Avatar } from './Avatar'
import type { AvatarData } from './avatarLogic'

const EFFECTS: Record<string, string[]> = {
  hug: ['💗', '💞', '💗'],
  kiss: ['💋', '💗', '💋'],
  highfive: ['✨', '💥', '✨'],
  holdhands: ['❤️', '💕'],
  dance: ['🎵', '🎶', '✨'],
  cuddle: ['💤', '💗', '💤'],
  pat: ['✨', '🌸'],
  wave: ['👋', '✨'],
  poke: ['❗', '💢'],
  love: ['💕', '❤️', '💖', '💗', '💕'],
  yes: ['🎉', '✅', '🥳', '✨'],
  no: ['❌', '💢', '🙅'],
  maybe: ['🤔', '❔'],
  counter: ['💡', '✨'],
}

/**
 * Our two avatars side by side, doing an action together (hug, kiss, high five…). Change `play`
 * to run the animation again.
 */
export function AvatarScene({
  left,
  right,
  action,
  play = 0,
  small,
  speech,
}: {
  left: AvatarData
  right: AvatarData
  action: string | null
  play?: number
  small?: boolean
  /** A speech bubble over one of them ("YES!!", "NOOOOO!"); that one does the action alone. */
  speech?: { side: 'left' | 'right'; text: string }
}) {
  const closed = action === 'hug' || action === 'cuddle'
  const kiss = action === 'kiss'
  return (
    <div
      key={`${action}-${play}`}
      className={`avatar-scene${action ? ` act-${action}` : ''}${small ? ' small' : ''}${speech ? ` speaker-${speech.side}` : ''}`}
      aria-hidden
    >
      {speech && <span className={`scene-speech ${speech.side}`}>{speech.text}</span>}
      <div className="scene-floor" />
      <div className="scene-person left">
        <Avatar data={left} face={kiss ? 'kiss' : closed ? 'closed' : undefined} />
      </div>
      <div className="scene-person right">
        <Avatar data={right} face={kiss ? 'kiss' : closed ? 'closed' : undefined} />
      </div>
      {action &&
        (EFFECTS[action] ?? []).map((e, i) => (
          <span key={i} className="scene-fx" style={{ ['--i' as string]: i, ['--n' as string]: (EFFECTS[action] ?? []).length }}>
            {e}
          </span>
        ))}
    </div>
  )
}
