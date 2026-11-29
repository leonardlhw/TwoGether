import { useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import { formatSeconds } from '../../lib/recorder'

/** A voice message: play/pause, a progress bar you can tap to jump, and the time. */
export function VoiceNote({ audioId, seconds }: { audioId: string; seconds?: number }) {
  const url = usePhotoUrl(audioId) // voice files are fetched the same way as photos
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [length, setLength] = useState(seconds ?? 0)

  useEffect(() => {
    const a = audio.current
    if (!a) return
    const tick = () => setPosition(a.currentTime)
    const meta = () => Number.isFinite(a.duration) && a.duration > 0 && setLength(a.duration)
    const end = () => {
      setPlaying(false)
      setPosition(0)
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
      a.play().then(() => setPlaying(true), () => setPlaying(false))
    }
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    e.stopPropagation()
    const a = audio.current
    if (!a || !length) return
    const rect = e.currentTarget.getBoundingClientRect()
    a.currentTime = ((e.clientX - rect.left) / rect.width) * length
  }

  return (
    <div className="voice-note">
      <button className="voice-play" onClick={toggle} disabled={!url} aria-label={playing ? t('Pause') : t('Play voice message')}>
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="voice-track" onClick={seek}>
        <span style={{ width: `${length ? Math.min(100, (position / length) * 100) : 0}%` }} />
      </div>
      <span className="voice-time">{formatSeconds(playing || position ? position : length)}</span>
      {url && <audio ref={audio} src={url} preload="metadata" />}
    </div>
  )
}
