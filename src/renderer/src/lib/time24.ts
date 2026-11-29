/**
 * 24-hour time, typed (2.3.2). The browser's own <input type="time"> follows
 * the computer's locale: on an English system it shows "10:00 AM" and, in a
 * narrow field, "10:00 AI" / "04:00 P". Clinics in Estonia, Latvia and Russia
 * read 24-hour time, so Wivo's time fields are text fields that take what a
 * person types ("930", "9:30", "09.30", "21") and keep "HH:MM".
 */

/** "930" / "9:30" / "09.30" / "9" → "09:30" / "09:00"; empty → ""; anything else → null. */
export function normaliseTime(raw: string): string | null {
  const s = raw.trim()
  if (s === '') return ''
  let h: number
  let m: number
  const sep = s.match(/^(\d{1,2})\s*[:.,h ]\s*(\d{1,2})$/)
  if (sep) {
    h = Number(sep[1])
    m = Number(sep[2].length === 1 ? `${sep[2]}0` : sep[2])
  } else if (/^\d{1,4}$/.test(s)) {
    if (s.length <= 2) { h = Number(s); m = 0 }
    else { h = Number(s.slice(0, s.length - 2)); m = Number(s.slice(-2)) }
  } else {
    return null
  }
  if (!Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** The time part of "YYYY-MM-DDTHH:mm" (datetime-local), "" when there is none. */
export const timeOf = (dateTime: string | null | undefined): string => (dateTime ?? '').split('T')[1]?.slice(0, 5) ?? ''
/** The date part of "YYYY-MM-DDTHH:mm", "" when there is none. */
export const dateOf = (dateTime: string | null | undefined): string => (dateTime ?? '').split('T')[0] ?? ''
