import Decimal from 'decimal.js'

const GROUPED_OR_PLAIN_NUMBER =
  /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Parse a rupee string or number into exact integer paise.
 * Supports plain values ("28584", "-0.50", 1250.5) and Indian/Western
 * comma-grouped values ("1,25,000.00", "12,345.00").
 * Returns null if the input is not a valid amount with at most 2 decimals.
 */
export function parseRupeesToPaise(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return null
  }

  const raw = String(value).trim()
  if (!raw || !GROUPED_OR_PLAIN_NUMBER.test(raw)) {
    return null
  }

  const cleaned = raw.replace(/,/g, '')
  let dec
  try {
    dec = new Decimal(cleaned)
  } catch {
    return null
  }

  const scaled = dec.mul(100)
  if (!scaled.isInteger()) {
    return null
  }

  const paise = scaled.toNumber()
  if (!Number.isSafeInteger(paise)) {
    return null
  }

  return paise === 0 ? 0 : paise
}

/**
 * Convert integer paise to a fixed 2-decimal rupee string (e.g. "1250.00").
 * Never emits "-0.00".
 */
export function formatPaise(paise) {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected safe integer paise, got ${paise}`)
  }
  if (paise === 0) return '0.00'

  const negative = paise < 0
  const abs = Math.abs(paise)
  const rupees = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  return `${negative ? '-' : ''}${rupees}.${frac}`
}

/**
 * Normalize a rupee string or number into a 2-decimal rupee string.
 * Throws if the value is invalid.
 */
export function formatRupees(value) {
  const paise = parseRupeesToPaise(value)
  if (paise === null) {
    throw new Error(`Invalid rupee amount: ${JSON.stringify(value)}`)
  }
  return formatPaise(paise)
}

/**
 * Format integer paise as Indian currency string (e.g. "₹1,23,456.50" or "-₹50.00").
 */
export function formatINRFromPaise(paise) {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected safe integer paise, got ${paise}`)
  }
  if (paise === 0) return INR_FORMATTER.format(0)

  const negative = paise < 0
  const absRupees = Math.abs(paise) / 100
  return `${negative ? '-' : ''}${INR_FORMATTER.format(absRupees)}`
}

/**
 * Format a rupee string or number in Indian currency format.
 * Returns "" if the input is null/undefined/invalid.
 */
export function formatINR(value) {
  const paise = parseRupeesToPaise(value)
  if (paise === null) return ''
  return formatINRFromPaise(paise)
}

/**
 * Normalize user amount search input by stripping currency symbols, commas, and spaces.
 * Example: "₹1,250.00" -> "1250.00", "1,250" -> "1250".
 */
export function normalizeAmountQuery(query) {
  return String(query ?? '')
    .replace(/₹/g, '')
    .replace(/\binr\b/gi, '')
    .replace(/[,\s]/g, '')
    .trim()
}

/**
 * Match a rupee amount (e.g. "1250.00") against a user search query
 * such as "1,250", "1250", "1250.0", "1250.00", or "₹1,250".
 */
export function matchesAmountQuery(amount, query) {
  const normalizedQuery = normalizeAmountQuery(query)
  if (!normalizedQuery) return true

  const paise = parseRupeesToPaise(amount)
  if (paise === null) return false

  const formatted = formatPaise(paise)
  if (formatted.includes(normalizedQuery)) return true

  const queryPaise = parseRupeesToPaise(normalizedQuery)
  if (queryPaise !== null && queryPaise === paise) return true

  return false
}
