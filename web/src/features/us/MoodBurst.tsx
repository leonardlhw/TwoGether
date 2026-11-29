import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { onTopic } from '../../lib/live'
import type { Item, MoodData, Space } from '../../lib/types'
import { moodFor } from './moods'

const SEEN_KEY = 'twogether.moodSeen'
const SHOW_MS = 3600

/** Lets the mood form celebrate straight away, without waiting for the server's live update. */
export function celebrateMood(mood: Item<MoodData>) {
  window.dispatchEvent(new CustomEvent('twogether:mood', { detail: mood }))
}

interface Burst {
  key: string
  face: string
  text: string
}

/**
 * When either of us checks in a mood, both screens fill with that mood's emoji for a few seconds.
 * Opening the app later also replays your partner's latest mood once, if you have not seen it yet.
 */
export function MoodBurst({ space }: { space: Space }) {
  const [burst, setBurst] = useState<Burst | null>(null)
  const seen = useRef<string | null>(readSeen())

  useEffect(() => {
    const name = (id: string) => space.members.find((m) => m.id === id)?.displayName ?? ''

    function show(mood: Item<MoodData>) {
      if (seen.current === mood.id) return
      seen.current = mood.id
      writeSeen(mood.id)
      const m = moodFor(mood.data.level)
      const text =
        mood.owner === space.me
          ? t("You're feeling {mood}", { mood: t(m.label) })
          : t('{name} is feeling {mood}', { name: name(mood.owner), mood: t(m.label) })
      setBurst({ key: mood.id, face: m.face, text })
      navigator.vibrate?.(60)
    }

    async function check(opening: boolean) {
      let latest: Item<MoodData> | undefined
      try {
        latest = (await api.listItems<MoodData>('mood', 1))[0]
      } catch {
        return
      }
      if (!latest || latest.id === seen.current) return
      const age = Date.now() - new Date(latest.createdAt).getTime()
      // Live: celebrate any new mood. Opening the app: only the partner's, and only from the last 12 hours.
      if (!opening || (latest.owner !== space.me && age < 12 * 3_600_000)) show(latest)
      else {
        seen.current = latest.id
        writeSeen(latest.id)
      }
    }

    const local = (e: Event) => show((e as CustomEvent<Item<MoodData>>).detail)
    window.addEventListener('twogether:mood', local)
    check(true)
    const stop = onTopic((topic) => {
      if (topic === 'mood') check(false)
      else if (topic === '*') check(true)
    })
    return () => {
      window.removeEventListener('twogether:mood', local)
      stop()
    }
  }, [space])

  useEffect(() => {
    if (!burst) return
    const timer = setTimeout(() => setBurst(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [burst])

  if (!burst) return null
  return <BurstOverlay burst={burst} onClose={() => setBurst(null)} />
}

function BurstOverlay({ burst, onClose }: { burst: Burst; onClose: () => void }) {
  // Positions are random but fixed for this burst, so re-renders do not reshuffle them.
  const drops = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.1,
        duration: 1.8 + Math.random() * 1.4,
        size: 28 + Math.random() * 30,
        spin: (Math.random() - 0.5) * 120,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst.key],
  )

  return (
    <div className="burst" onClick={onClose} role="status" aria-live="polite">
      {drops.map((d) => (
        <span
          key={d.id}
          className="burst-drop"
          aria-hidden
          style={{
            left: `${d.left}%`,
            fontSize: d.size,
            animationDelay: `${d.delay}s`,
            animationDuration: `${d.duration}s`,
            ['--spin' as string]: `${d.spin}deg`,
          }}
        >
          {burst.face}
        </span>
      ))}
      <div className="burst-card">
        <span className="burst-face" aria-hidden>
          {burst.face}
        </span>
        <p>{burst.text}</p>
      </div>
    </div>
  )
}

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

function writeSeen(id: string) {
  try {
    localStorage.setItem(SEEN_KEY, id)
  } catch {
    // not important
  }
}
