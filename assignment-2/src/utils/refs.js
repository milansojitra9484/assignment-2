/**
 * Normalize a reference / cheque number for comparison:
 * keep only ASCII digits, then strip leading zeros.
 * Returns "" if nothing remains (meaning "no reference").
 */
export function normalizeRef(value) {
  if (value === null || value === undefined) return ''
  const digits = String(value).replace(/\D/g, '')
  const stripped = digits.replace(/^0+/, '')
  return stripped
}

/**
 * Return true if the value contains a meaningful (non-empty normalized) reference.
 */
export function hasRef(value) {
  return normalizeRef(value) !== ''
}

/**
 * Return true when both values have non-empty normalized references and they match.
 */
export function refsEqual(a, b) {
  const normA = normalizeRef(a)
  const normB = normalizeRef(b)
  return normA !== '' && normA === normB
}

/**
 * Trim narration and collapse every run of whitespace (including line breaks) to one space.
 */
export function normalizeNarration(value) {
  if (value === null || value === undefined) return ''
  return String(value).trim().replace(/\s+/g, ' ')
}

/**
 * Case-insensitive, whitespace-normalized narration key for transaction equality checks.
 */
export function narrationKey(value) {
  return normalizeNarration(value).toLowerCase()
}
