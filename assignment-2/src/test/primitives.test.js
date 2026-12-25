import { describe, expect, it } from 'vitest'
import {
  formatINR,
  formatINRFromPaise,
  formatPaise,
  formatRupees,
  matchesAmountQuery,
  normalizeAmountQuery,
  parseRupeesToPaise,
} from '../utils/money.js'
import {
  diffCalendarDays,
  formatDisplayDate,
  isISODate,
  isValidYMD,
  parseCompactDate,
  parseDetailedDate,
  parseLegacyDate,
  toISTDate,
} from '../utils/dates.js'
import {
  hasRef,
  narrationKey,
  normalizeNarration,
  normalizeRef,
  refsEqual,
} from '../utils/refs.js'

describe('money helpers', () => {
  it('parses plain, integer, negative, and Indian/Western grouped amounts to exact paise', () => {
    expect(parseRupeesToPaise('1250.00')).toBe(125000)
    expect(parseRupeesToPaise('28584')).toBe(2858400)
    expect(parseRupeesToPaise('-0.50')).toBe(-50)
    expect(parseRupeesToPaise('1,25,000.00')).toBe(12500000)
    expect(parseRupeesToPaise('12,345.5')).toBe(1234550)
    expect(parseRupeesToPaise(18500)).toBe(1850000)
    expect(parseRupeesToPaise(0.1) + parseRupeesToPaise(0.2)).toBe(30)
    expect(parseRupeesToPaise('-0.00')).toBe(0)
    expect(Object.is(parseRupeesToPaise('-0.00'), 0)).toBe(true)
  })

  it('rejects malformed or over-precision amounts', () => {
    expect(parseRupeesToPaise('')).toBeNull()
    expect(parseRupeesToPaise(null)).toBeNull()
    expect(parseRupeesToPaise(undefined)).toBeNull()
    expect(parseRupeesToPaise(NaN)).toBeNull()
    expect(parseRupeesToPaise(Infinity)).toBeNull()
    expect(parseRupeesToPaise('12.345')).toBeNull()
    expect(parseRupeesToPaise('12,,34.00')).toBeNull()
    expect(parseRupeesToPaise('abc')).toBeNull()
  })

  it('formats paise and rupees to fixed 2 decimals without -0.00', () => {
    expect(formatPaise(0)).toBe('0.00')
    expect(formatPaise(-0)).toBe('0.00')
    expect(formatPaise(125000)).toBe('1250.00')
    expect(formatPaise(-50)).toBe('-0.50')
    expect(formatRupees('25000')).toBe('25000.00')
    expect(() => formatRupees('bad')).toThrow()
  })

  it('formats Indian currency strings cleanly including negatives', () => {
    expect(formatINR('123456.50')).toBe('₹1,23,456.50')
    expect(formatINR('0')).toBe('₹0.00')
    expect(formatINR('-1234.50')).toBe('-₹1,234.50')
    expect(formatINRFromPaise(64572688)).toBe('₹6,45,726.88')
    expect(formatINR('bad')).toBe('')
  })

  it('normalizes and matches flexible amount search queries', () => {
    expect(normalizeAmountQuery('₹1,250.00')).toBe('1250.00')
    expect(matchesAmountQuery('1250.00', '1,250')).toBe(true)
    expect(matchesAmountQuery('1250.00', '1250')).toBe(true)
    expect(matchesAmountQuery('1250.00', '₹1,250.00')).toBe(true)
    expect(matchesAmountQuery('1250.00', '1250.5')).toBe(false)
    expect(matchesAmountQuery('1250.00', '')).toBe(true)
  })
})

describe('date helpers (IST UTC+05:30)', () => {
  it('converts UTC timestamps across IST midnight boundaries accurately', () => {
    // BE-0048: 2026-04-30T19:00:00Z -> 2026-05-01 00:30 IST
    expect(toISTDate('2026-04-30T19:00:00Z')).toBe('2026-05-01')
    // BE-0049: 2026-04-30T19:45:00Z -> 2026-05-01 01:15 IST
    expect(toISTDate('2026-04-30T19:45:00Z')).toBe('2026-05-01')
    // BE-0132: 2026-06-30T18:00:00Z -> 2026-06-30 23:30 IST
    expect(toISTDate('2026-06-30T18:00:00Z')).toBe('2026-06-30')
    // BE-0133: 2026-06-30T20:30:00Z -> 2026-07-01 02:00 IST
    expect(toISTDate('2026-06-30T20:30:00Z')).toBe('2026-07-01')
    // Direct ISO date passes through unchanged
    expect(toISTDate('2026-04-06')).toBe('2026-04-06')
  })

  it('validates Gregorian calendar dates strictly', () => {
    expect(isValidYMD(2024, 2, 29)).toBe(true)
    expect(isValidYMD(2026, 2, 29)).toBe(false)
    expect(isValidYMD(2026, 4, 31)).toBe(false)
    expect(isISODate('2026-04-30')).toBe(true)
    expect(isISODate('2026-04-31')).toBe(false)
  })

  it('parses detailed, compact, and legacy CSV date formats', () => {
    expect(parseDetailedDate('06/04/2026')).toBe('2026-04-06')
    expect(parseDetailedDate('31/04/2026')).toBeNull()
    expect(parseCompactDate('31-May-2026')).toBe('2026-05-31')
    expect(parseCompactDate('05-jan-2026')).toBe('2026-01-05')
    expect(parseCompactDate('32-May-2026')).toBeNull()
    expect(parseLegacyDate('13-06-26')).toBe('2026-06-13')
    expect(parseLegacyDate('29-02-26')).toBeNull()
  })

  it('formats display dates and computes calendar day gaps', () => {
    expect(formatDisplayDate('2026-04-06')).toBe('06/04/2026')
    expect(formatDisplayDate('invalid')).toBe('')
    expect(diffCalendarDays('2026-04-30', '2026-05-01')).toBe(1)
    expect(diffCalendarDays('2026-04-12', '2026-04-10')).toBe(2)
    expect(diffCalendarDays('2026-04-10', '2026-04-10')).toBe(0)
  })
})

describe('reference and narration helpers', () => {
  it('normalizes references by keeping digits and stripping leading zeros', () => {
    expect(normalizeRef('CHQ 000451')).toBe('451')
    expect(normalizeRef('451')).toBe('451')
    expect(normalizeRef('000000000452')).toBe('452')
    expect(normalizeRef('000000000000')).toBe('')
    expect(normalizeRef('CHQ ---')).toBe('')
    expect(normalizeRef(null)).toBe('')
    expect(hasRef('000000000000')).toBe(false)
    expect(hasRef('CHQ 452')).toBe(true)
    expect(refsEqual('CHQ 000451', '451')).toBe(true)
    expect(refsEqual('000000000000', '')).toBe(false)
    expect(refsEqual('000460', '461')).toBe(false)
  })

  it('normalizes multiline narration whitespace and builds case-insensitive keys', () => {
    const raw = '  NEFT CR-Sharma Enterprises\r\nINV  2231, 2232  '
    expect(normalizeNarration(raw)).toBe('NEFT CR-Sharma Enterprises INV 2231, 2232')
    expect(narrationKey('UPI/DR/610045/Tea  Point')).toBe('upi/dr/610045/tea point')
  })
})
