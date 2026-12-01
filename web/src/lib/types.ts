/** Dates are plain calendar days, 'YYYY-MM-DD', so time zones never shift them. */
export type ISODate = string

export type Visibility = 'shared' | 'private'

/** What the sign-in screen offers: set up, join with a code, or sign in. */
export type SpaceState = 'NEW' | 'WAITING_FOR_PARTNER' | 'FULL' | 'OPEN'

export interface Member {
  id: string
  /** The short name shown in most places (my display name, or my first name). */
  displayName: string
  /** My full name, for when it matters: emergencies, leaving our space, my profile. */
  fullName?: string
  /** The display name I chose, if any (null: first name is used). */
  nickname?: string | null
  /** 'male', 'female' or 'other'; null if not said. */
  gender?: string | null
  birthday: ISODate | null
}

export interface Space {
  name: string
  /** The day we got together. */
  startDate: ISODate | null
  /** Shown until the second partner joins; null once the space is locked. */
  inviteCode: string | null
  /** When the invite code stops working (7 days after it was made). */
  inviteExpiresAt: string | null
  members: Member[]
  /** My member id. */
  me: string
  /** Someone asked to leave and is waiting for the other to approve. */
  leaveRequest?: { by: string; at: string } | null
  /** The username I sign in with (only ever mine). */
  myUsername?: string | null
}

/**
 * Every record in the app (a mood, a nudge, a countdown, later expenses and food places) is an Item.
 * `kind` says what it is and `data` holds its fields.
 */
export interface Item<T> {
  id: string
  kind: string
  owner: string
  visibility: Visibility
  data: T
  createdAt: string
  updatedAt: string
}

export type MoodLevel = 1 | 2 | 3 | 4 | 5

export interface MoodData {
  level: MoodLevel
  note?: string
  /** Why: keys from MOOD_REASONS ('work', 'tired'…). */
  reasons?: string[]
}

/** A quick reply sent to the partner, like "Sending a hug". */
export interface NudgeData {
  text: string
  to: string
  /** Sent with the "Thinking of you" button (it can trigger an automatic letter). */
  thinking?: boolean
}

export interface CountdownData {
  title: string
  date: ISODate
}

/** Someone's full name (older saved data may not have it yet). */
export function fullNameOf(m: Member | undefined | null): string {
  return m?.fullName || m?.displayName || ''
}
