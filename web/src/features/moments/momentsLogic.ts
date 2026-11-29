import type { Item } from '../../lib/types'

/** A moment: what's happening right now. A photo (with a caption) or words on a colour. Lasts 24 hours. */
export interface MomentData {
  photoId: string | null
  text: string
  /** Background for words-only moments (a BACKGROUNDS key). */
  bg: string
  caption: string
}

/** How far each of us has watched the other's moments (one per person, shared so the poster sees "Seen"). */
export interface MomentSeenData {
  lastSeenAt: string
}

export const DAY_MS = 86_400_000

export const BACKGROUNDS: Record<string, string> = {
  sunset: 'linear-gradient(160deg, #ff7e5f, #feb47b)',
  rose: 'linear-gradient(160deg, #e8578f, #f7a6c4)',
  ocean: 'linear-gradient(160deg, #2f7fd6, #7fd3e8)',
  mint: 'linear-gradient(160deg, #1b9470, #a3e4c5)',
  grape: 'linear-gradient(160deg, #6a3dd6, #d17bd8)',
  night: 'linear-gradient(160deg, #1d2140, #4a3f78)',
}

/** Moments from the last 24 hours, oldest first (the order you watch them). */
export function activeMoments(all: Item<MomentData>[], owner: string, now = Date.now()): Item<MomentData>[] {
  return all
    .filter((m) => m.owner === owner && now - new Date(m.createdAt).getTime() < DAY_MS)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function seenUpTo(seen: Item<MomentSeenData>[] | null, viewer: string): string {
  return seen?.find((s) => s.owner === viewer)?.data.lastSeenAt ?? ''
}

/** Does this list have something the viewer hasn't watched yet? */
export function hasUnseen(moments: Item<MomentData>[], lastSeenAt: string): boolean {
  return moments.some((m) => m.createdAt > lastSeenAt)
}

/** Where to start watching: the first moment not seen yet, or the first one. */
export function startIndex(moments: Item<MomentData>[], lastSeenAt: string): number {
  const i = moments.findIndex((m) => m.createdAt > lastSeenAt)
  return i < 0 ? 0 : i
}
