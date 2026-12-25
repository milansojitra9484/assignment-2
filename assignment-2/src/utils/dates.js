import {
  addMinutes,
  differenceInCalendarDays,
  format,
  isMatch,
  isValid,
  parse,
  parseISO,
} from 'date-fns'

const IST_OFFSET_MINUTES = 330 // UTC+05:30

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DETAILED_DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/
const COMPACT_DATE_RE = /^\d{2}-[A-Za-z]{3}-\d{4}$/
const LEGACY_DATE_RE = /^\d{2}-\d{2}-\d{2}$/

const REF_DATE = new Date(2000, 0, 1)

/**
 * Parse a YYYY-MM-DD string into a Date at local midnight (no timezone shift).
 * Returns null if the string is malformed or not a real calendar date.
 */
function parseLocalISO(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!ISO_DATE_RE.test(trimmed)) return null
  const parsed = parse(trimmed, 'yyyy-MM-dd', REF_DATE)
  if (!isValid(parsed) || format(parsed, 'yyyy-MM-dd') !== trimmed) {
    return null
  }
  return parsed
}

/**
 * Strictly validate a Gregorian calendar date (rejects 2026-02-29, 2026-04-31, etc.).
 */
export function isValidYMD(year, month, day) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return parseLocalISO(iso) !== null
}

/**
 * Check whether a string is a strictly valid YYYY-MM-DD date.
 */
export function isISODate(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return ISO_DATE_RE.test(trimmed) && isMatch(trimmed, 'yyyy-MM-dd') && parseLocalISO(trimmed) !== null
}

/**
 * Convert an ISO timestamp (e.g. "2026-04-30T19:00:00Z") to its IST (UTC+05:30)
 * calendar date string "YYYY-MM-DD" ("2026-05-01").
 * If given a valid "YYYY-MM-DD" string directly, returns it unchanged.
 */
export function toISTDate(isoTimestamp) {
  if (typeof isoTimestamp !== 'string') {
    throw new Error(`Invalid timestamp: ${JSON.stringify(isoTimestamp)}`)
  }
  const trimmed = isoTimestamp.trim()
  if (isISODate(trimmed)) return trimmed

  const parsed = parseISO(trimmed)
  if (!isValid(parsed)) {
    throw new Error(`Invalid timestamp: ${JSON.stringify(isoTimestamp)}`)
  }

  return addMinutes(parsed, IST_OFFSET_MINUTES).toISOString().slice(0, 10)
}

/**
 * Format a "YYYY-MM-DD" date string as "DD/MM/YYYY" without timezone conversion.
 */
export function formatDisplayDate(ymd) {
  const parsed = parseLocalISO(ymd)
  if (!parsed) return ''
  return format(parsed, 'dd/MM/yyyy')
}

/**
 * Absolute calendar day gap between two "YYYY-MM-DD" strings (DST/timezone independent).
 */
export function diffCalendarDays(dateA, dateB) {
  const parsedA = parseLocalISO(dateA)
  const parsedB = parseLocalISO(dateB)
  if (!parsedA || !parsedB) {
    throw new Error(`Invalid ISO dates: ${JSON.stringify(dateA)}, ${JSON.stringify(dateB)}`)
  }
  return Math.abs(differenceInCalendarDays(parsedA, parsedB))
}

/**
 * Parse "DD/MM/YYYY" (detailed format) into "YYYY-MM-DD" or null if invalid.
 */
export function parseDetailedDate(str) {
  if (typeof str !== 'string') return null
  const trimmed = str.trim()
  if (!DETAILED_DATE_RE.test(trimmed)) return null
  const parsed = parse(trimmed, 'dd/MM/yyyy', REF_DATE)
  if (!isValid(parsed) || format(parsed, 'dd/MM/yyyy') !== trimmed) {
    return null
  }
  return format(parsed, 'yyyy-MM-dd')
}

/**
 * Parse "DD-MMM-YYYY" (compact format, e.g. "31-May-2026") into "YYYY-MM-DD" or null.
 */
export function parseCompactDate(str) {
  if (typeof str !== 'string') return null
  const trimmed = str.trim()
  if (!COMPACT_DATE_RE.test(trimmed)) return null
  const parsed = parse(trimmed, 'dd-MMM-yyyy', REF_DATE)
  if (!isValid(parsed) || format(parsed, 'dd-MMM-yyyy').toLowerCase() !== trimmed.toLowerCase()) {
    return null
  }
  return format(parsed, 'yyyy-MM-dd')
}

/**
 * Parse "DD-MM-YY" (legacy format, e.g. "13-06-26" -> "2026-06-13") into "YYYY-MM-DD" or null.
 */
export function parseLegacyDate(str) {
  if (typeof str !== 'string') return null
  const trimmed = str.trim()
  if (!LEGACY_DATE_RE.test(trimmed)) return null
  const parsed = parse(trimmed, 'dd-MM-yy', REF_DATE)
  if (!isValid(parsed) || format(parsed, 'dd-MM-yy') !== trimmed) {
    return null
  }
  return format(parsed, 'yyyy-MM-dd')
}
