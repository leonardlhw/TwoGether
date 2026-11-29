import type { ISODate } from '../../lib/types'

export interface Zodiac {
  id: string
  name: string
  symbol: string
  /** Star positions in a 100 × 100 box. */
  stars: [number, number][]
  /** Lines between stars (indexes into `stars`). */
  lines: [number, number][]
}

/** The 12 signs, with simplified constellation shapes, in calendar order from Capricorn. */
export const ZODIAC: (Zodiac & { from: string })[] = [
  { id: 'capricorn', name: 'Capricorn', symbol: '♑', from: '12-22', stars: [[10, 30], [40, 35], [70, 25], [90, 40], [60, 75], [30, 65]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
  { id: 'aquarius', name: 'Aquarius', symbol: '♒', from: '01-20', stars: [[10, 30], [25, 45], [40, 30], [55, 45], [70, 30], [85, 45], [15, 70], [35, 82], [55, 70]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [6, 7], [7, 8]] },
  { id: 'pisces', name: 'Pisces', symbol: '♓', from: '02-19', stars: [[8, 20], [22, 35], [40, 60], [55, 85], [70, 55], [85, 35], [92, 18], [78, 12]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 5]] },
  { id: 'aries', name: 'Aries', symbol: '♈', from: '03-21', stars: [[10, 65], [40, 45], [65, 38], [82, 48]], lines: [[0, 1], [1, 2], [2, 3]] },
  { id: 'taurus', name: 'Taurus', symbol: '♉', from: '04-20', stars: [[10, 15], [35, 42], [50, 55], [62, 48], [80, 22], [55, 70], [88, 85]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]] },
  { id: 'gemini', name: 'Gemini', symbol: '♊', from: '05-21', stars: [[25, 10], [28, 38], [32, 66], [36, 90], [62, 10], [65, 38], [68, 66], [72, 90]], lines: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [0, 4]] },
  { id: 'cancer', name: 'Cancer', symbol: '♋', from: '06-21', stars: [[50, 15], [50, 48], [22, 82], [78, 78]], lines: [[0, 1], [1, 2], [1, 3]] },
  { id: 'leo', name: 'Leo', symbol: '♌', from: '07-23', stars: [[82, 18], [66, 12], [55, 22], [60, 38], [50, 52], [18, 58], [28, 82], [55, 75]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 4]] },
  { id: 'virgo', name: 'Virgo', symbol: '♍', from: '08-23', stars: [[8, 30], [28, 35], [45, 45], [62, 38], [78, 50], [45, 72], [92, 62]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [4, 6]] },
  { id: 'libra', name: 'Libra', symbol: '♎', from: '09-23', stars: [[50, 12], [22, 45], [78, 45], [28, 82], [72, 82]], lines: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4]] },
  { id: 'scorpio', name: 'Scorpio', symbol: '♏', from: '10-23', stars: [[8, 18], [22, 28], [38, 38], [48, 55], [52, 70], [62, 84], [78, 88], [90, 76]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]] },
  { id: 'sagittarius', name: 'Sagittarius', symbol: '♐', from: '11-22', stars: [[18, 62], [34, 45], [50, 50], [55, 72], [34, 78], [70, 36], [84, 52]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [2, 5], [5, 6], [6, 3]] },
]

/** Someone's star sign from their birthday ('YYYY-MM-DD'), or null without one. */
export function zodiacOf(birthday: ISODate | null | undefined): Zodiac | null {
  if (!birthday || birthday.length < 10) return null
  const md = birthday.slice(5, 10)
  // The last sign (in calendar order) starting on or before this day; early January is still Capricorn.
  let sign = ZODIAC[0]
  for (const z of [...ZODIAC].sort((a, b) => a.from.localeCompare(b.from))) if (md >= z.from) sign = z
  return sign
}
