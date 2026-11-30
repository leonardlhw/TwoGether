import { describe, expect, it } from 'vitest'
import { parseIcs } from './ics'

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Asia/Kuala_Lumpur:20261202T090000',
  'DTEND;TZID=Asia/Kuala_Lumpur:20261202T110000',
  'SUMMARY:Maths\\, lecture',
  'RRULE:FREQ=WEEKLY;UNTIL=20270130T000000Z',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261205',
  'SUMMARY:Holiday',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261203T140000',
  'DTEND:20261203T153000',
  'SUMMARY:Dentist with a very long name that keeps going and',
  '  continues here',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20250101T100000',
  'DTEND:20250101T110000',
  'SUMMARY:Old',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

describe('calendar import', () => {
  it('keeps timed events (weekly ones weekly) and skips all-day and old ones', () => {
    const list = parseIcs(ICS, 'me', '2026-11-30', '2027-03-01')
    expect(list).toEqual([
      { title: 'Maths, lecture', date: '2026-12-02', start: '09:00', end: '11:00', who: 'me', repeat: 'weekly', until: '2027-01-30' },
      { title: 'Dentist with a very long name that keeps going and continues', date: '2026-12-03', start: '14:00', end: '15:30', who: 'me', repeat: 'none', until: null },
    ])
  })
})
