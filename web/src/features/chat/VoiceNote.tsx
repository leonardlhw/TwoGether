import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import { formatSeconds } from '../../lib/recorder'

const SPEEDS = [1, 1.5, 2]
const SPEED_KEY = 'twogether.voiceSpeed'

function savedSpeed(): number {
  try {
    const n = Number(localStorage.getItem(SPEED_KEY))
    return SPEEDS.includes(n) ? n : 1
  } catch {
    return 1
  }
}

/**
 * A voice message: play/pause, a progress bar you can tap to jump, the time, and 1× / 1.5× / 2× speed.
 * One I haven't played yet is bright with a dot; once played it goes quiet. On my own, 🎧 says they listened.
 */
export function VoiceNote({
  audioId,
  seconds,
  transcript,
  heard,
  mine,
  onPlay,
}: {
  audioId: string
  seconds?: number
  transcript?: string
  heard?: boolean
  mine?: boolean
  onPlay?: () => void
}) {
  // Played here just now: show it as heard straight away, before the server says so.
  const [playedHere, setPlayedHere] = useState(false)
  const listened = heard || playedHere
  const [showText, setShowText] = useState(false)
  const url = usePhotoUrl(audioId) // voice files are fetched the same way as photos
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [length, setLength] = useState(seconds ?? 0)
  const [speed, setSpeed] = useState(savedSpeed)

  // One speed for every voice message, like WhatsApp; it sticks for next time.
  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed
  }, [speed, url])

  function nextSpeed(e: React.MouseEvent) {
    e.stopPropagation()
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    setSpeed(next)
    try {
      localStorage.setItem(SPEED_KEY, String(next))
    } catch {
      // only this time
    }
  }

  // The bar follows the sound every frame (the player only reports its time ~4 times a second,
  // which made it jump). It's moved directly, without redrawing the message.
  const bar = useRef<HTMLSpanElement>(null)
  const show = (at: number) => {
    if (bar.current) bar.current.style.transform = `scaleX(${length ? Math.min(1, at / length) : 0})`
  }
  // Paused or stopped: put the bar where the sound is (playing, the frame loop below moves it).
  useLayoutEffect(() => {
    if (!playing) show(position)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, position, length])
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const step = () => {
      if (audio.current) show(audio.current.currentTime)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, length])

  useEffect(() => {
    const a = audio.current
    if (!a) return
    const tick = () => setPosition(a.currentTime)
    const meta = () => Number.isFinite(a.duration) && a.duration > 0 && setLength(a.duration)
    const end = () => {
      setPlaying(false)
      setPosition(0)
      if (bar.current) bar.current.style.transform = 'scaleX(0)'
    }
    a.addEventListener('timeupdate', tick)
    a.addEventListener('loadedmetadata', meta)
    a.addEventListener('ended', end)
    return () => {
      a.removeEventListener('timeupdate', tick)
      a.removeEventListener('loadedmetadata', meta)
      a.removeEventListener('ended', end)
    }
  }, [url])

  function toggle(e: React.MouseEvent) {
    e.stopPropagation()
    const a = audio.current
    if (!a) return
    if (playing) {
      a.pause()
      setPlaying(false)
    } else {
      a.playbackRate = speed
      a.play().then(() => {
        setPlaying(true)
        if (!mine && !listened) {
          setPlayedHere(true)
          onPlay?.()
        }
      }, () => setPlaying(false))
    }
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    e.stopPropagation()
    const a = audio.current
    if (!a || !length) return
    const rect = e.currentTarget.getBoundingClientRect()
    a.currentTime = ((e.clientX - rect.left) / rect.width) * length
    setPosition(a.currentTime)
    show(a.currentTime)
  }

  return (
    <div className="voice-wrap">
    <div className={['voice-note', mine ? 'sent' : listened ? 'heard' : 'unheard'].join(' ')}>
      <button className="voice-play" onClick={toggle} disabled={!url} aria-label={playing ? t('Pause') : t('Play voice message')}>
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="voice-track" onClick={seek}>
        <span ref={bar} />
      </div>
      <span className="voice-time">
        {formatSeconds(playing || position ? position : length)}
        {!mine && !listened && <span className="voice-dot" aria-label={t('Not played yet')} />}
        {mine && heard && (
          <span className="voice-heard" title={t('Listened')} aria-label={t('Listened')}>
            {' '}🎧
          </span>
        )}
      </span>
      <button className={speed !== 1 ? 'voice-speed on' : 'voice-speed'} onClick={nextSpeed} aria-label={t('Playback speed {n}×', { n: speed })}>
        {speed}×
      </button>
      {url && <audio ref={audio} src={url} preload="metadata" />}
    </div>
    {transcript && (
      <button
        type="button"
        className="voice-text-toggle"
        onClick={(e) => {
          e.stopPropagation()
          setShowText((v) => !v)
        }}
      >
        {showText ? t('Hide text') : `Aa ${t('Show text')}`}
      </button>
    )}
    {transcript && showText && <p className="voice-transcript">{transcript}</p>}
    </div>
  )
}
