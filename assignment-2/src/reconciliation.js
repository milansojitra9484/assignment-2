import Papa from 'papaparse'
import {
  diffCalendarDays,
  parseCompactDate,
  parseDetailedDate,
  parseLegacyDate,
  toISTDate,
} from './utils/dates.js'
import { formatPaise, parseRupeesToPaise } from './utils/money.js'
import { narrationKey, normalizeNarration, normalizeRef } from './utils/refs.js'

const HEADER_SIGNATURES = {
  detailed: ['date', 'narration', 'chq./ref.no.', 'withdrawal amt.', 'deposit amt.', 'closing balance'],
  compact: ['txn date', 'description', 'reference', 'amount', 'balance'],
  legacy: ['tran date', 'value date', 'particulars', 'cheque no', 'debit', 'credit', 'balance'],
}

const DR_CR_RE = /^(.+?)\s+(dr|cr)$/i

/**
 * Split raw CSV text into physical records while tracking each record's
 * 1-based starting line number (handles CRLF, LF, quoted newlines, and BOM).
 */
function splitCsvRecords(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '')
  const records = []
  let inQuotes = false
  let line = 1
  let recStartIdx = 0
  let recStartLine = 1

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (ch === '\r' || ch === '\n') {
      const isCRLF = ch === '\r' && text[i + 1] === '\n'
      if (!inQuotes) {
        records.push({ row: recStartLine, text: text.slice(recStartIdx, i) })
        line += 1
        if (isCRLF) i += 1
        recStartIdx = i + 1
        recStartLine = line
      } else {
        line += 1
        if (isCRLF) i += 1
      }
    }
  }

  if (recStartIdx < text.length) {
    records.push({ row: recStartLine, text: text.slice(recStartIdx), unclosedQuote: inQuotes })
  }

  return records
}

function parseCsvLine(record) {
  if (record.unclosedQuote) {
    return { cells: null, error: 'Unclosed quoted field' }
  }
  if (record.text.trim() === '') {
    return { cells: [''], error: null }
  }
  const result = Papa.parse(record.text, {
    delimiter: ',',
    header: false,
    skipEmptyLines: false,
  })
  const fatalErrors = (result.errors || []).filter(e => e.code !== 'UndetectableDelimiter')
  if (fatalErrors.length > 0) {
    return { cells: null, error: fatalErrors[0].message || 'Malformed CSV row' }
  }
  const cells = result.data[0] || []
  return { cells, error: null }
}

function normalizeHeaderCells(cells) {
  return cells.map(c => normalizeNarration(c).toLowerCase())
}

function matchesSignature(normalizedCells, signature) {
  if (normalizedCells.length < signature.length) return false
  return signature.every((col, idx) => normalizedCells[idx] === col)
}

function isBlankRow(cells) {
  return cells.every(c => String(c ?? '').trim() === '')
}

function detectFormat(parsedRecords) {
  for (let i = 0; i < parsedRecords.length; i += 1) {
    const rec = parsedRecords[i]
    if (!rec.cells || isBlankRow(rec.cells)) continue
    const norm = normalizeHeaderCells(rec.cells)
    for (const [format, sig] of Object.entries(HEADER_SIGNATURES)) {
      if (matchesSignature(norm, sig)) {
        return { format, headerIndex: i }
      }
    }
  }
  return { format: null, headerIndex: -1 }
}

function parseDrCrAmount(raw) {
  const trimmed = String(raw ?? '').trim()
  const match = DR_CR_RE.exec(trimmed)
  if (!match) return null
  const paise = parseRupeesToPaise(match[1].trim())
  if (paise === null || paise < 0) return null
  return { paise, tag: match[2].toLowerCase() }
}

function deriveOpeningFromFirstLine(line) {
  if (!line || line.balancePaise === null) return 0
  return line.direction === 'in'
    ? line.balancePaise - line.amountPaise
    : line.balancePaise + line.amountPaise
}

function buildStatementResult(format, validLines, errors, openingPaise, closingPaise) {
  const safeOpening = openingPaise ?? (validLines.length ? deriveOpeningFromFirstLine(validLines[0]) : 0)
  const safeClosing = closingPaise ?? (validLines.length ? validLines[validLines.length - 1].balancePaise ?? 0 : 0)

  let totalIn = 0
  let totalOut = 0
  for (const line of validLines) {
    if (line.direction === 'in') totalIn += line.amountPaise
    else totalOut += line.amountPaise
  }

  const expectedClosing = safeOpening + totalIn - totalOut
  const diffPaise = safeClosing - expectedClosing

  return {
    format,
    openingBalance: formatPaise(safeOpening),
    closingBalance: formatPaise(safeClosing),
    isBalanced: diffPaise === 0 && errors.length === 0,
    difference: formatPaise(diffPaise),
    lines: validLines.map(({ date, narration, ref, direction, amountPaise }) => ({
      date,
      narration,
      ref,
      direction,
      amount: formatPaise(amountPaise),
    })),
    errors,
  }
}

function parseDetailedStatement(parsedRecords, headerIndex) {
  const lines = []
  const errors = []
  let openingPaise = null
  let closingPaise = null
  let inSummary = false

  for (let i = headerIndex + 1; i < parsedRecords.length; i += 1) {
    const rec = parsedRecords[i]
    if (rec.error) {
      errors.push({ row: rec.row, message: rec.error })
      continue
    }
    const cells = rec.cells
    if (isBlankRow(cells)) continue

    const firstCell = normalizeNarration(cells[0]).toUpperCase()
    if (firstCell === 'STATEMENT SUMMARY') {
      inSummary = true
      continue
    }

    if (inSummary) {
      const lowerCells = normalizeHeaderCells(cells)
      if (lowerCells[0] === 'opening balance') continue
      const op = parseRupeesToPaise(cells[0])
      const cl = parseRupeesToPaise(cells[5])
      if (op !== null) openingPaise = op
      if (cl !== null) closingPaise = cl
      continue
    }

    if (cells.length < 6) {
      errors.push({ row: rec.row, message: `Expected 6 columns, got ${cells.length}` })
      continue
    }

    const rowErrors = []
    const date = parseDetailedDate(cells[0])
    if (!date) rowErrors.push(`Invalid date "${String(cells[0] ?? '').trim()}"`)

    const narration = normalizeNarration(cells[1])
    const ref = String(cells[2] ?? '').trim()

    const wRaw = String(cells[3] ?? '').trim()
    const dRaw = String(cells[4] ?? '').trim()
    const wPaise = wRaw === '' ? 0 : parseRupeesToPaise(wRaw)
    const dPaise = dRaw === '' ? 0 : parseRupeesToPaise(dRaw)

    let direction = null
    let amountPaise = null
    if (wPaise === null || wPaise < 0) {
      rowErrors.push(`Invalid withdrawal amount "${wRaw}"`)
    } else if (dPaise === null || dPaise < 0) {
      rowErrors.push(`Invalid deposit amount "${dRaw}"`)
    } else if (wPaise > 0 && dPaise > 0) {
      rowErrors.push('Row cannot have both withdrawal and deposit amounts')
    } else if (wPaise === 0 && dPaise === 0) {
      rowErrors.push('Row must have either a withdrawal or deposit amount greater than zero')
    } else if (wPaise > 0) {
      direction = 'out'
      amountPaise = wPaise
    } else {
      direction = 'in'
      amountPaise = dPaise
    }

    const balancePaise = parseRupeesToPaise(cells[5])
    if (balancePaise === null) {
      rowErrors.push(`Invalid closing balance "${String(cells[5] ?? '').trim()}"`)
    }

    if (rowErrors.length > 0) {
      errors.push({ row: rec.row, message: rowErrors.join('; ') })
      continue
    }

    lines.push({ date, narration, ref, direction, amountPaise, balancePaise })
  }

  return buildStatementResult('detailed', lines, errors, openingPaise, closingPaise)
}

function parseCompactStatement(parsedRecords, headerIndex) {
  const lines = []
  const errors = []

  for (let i = headerIndex + 1; i < parsedRecords.length; i += 1) {
    const rec = parsedRecords[i]
    if (rec.error) {
      errors.push({ row: rec.row, message: rec.error })
      continue
    }
    const cells = rec.cells
    if (isBlankRow(cells)) continue

    if (cells.length < 5) {
      errors.push({ row: rec.row, message: `Expected 5 columns, got ${cells.length}` })
      continue
    }

    const rowErrors = []
    const date = parseCompactDate(cells[0])
    if (!date) rowErrors.push(`Invalid date "${String(cells[0] ?? '').trim()}"`)

    const narration = normalizeNarration(cells[1])
    const ref = String(cells[2] ?? '').trim()

    const parsedAmt = parseDrCrAmount(cells[3])
    let direction = null
    let amountPaise = null
    if (!parsedAmt || parsedAmt.paise <= 0) {
      rowErrors.push(`Invalid amount "${String(cells[3] ?? '').trim()}"`)
    } else {
      direction = parsedAmt.tag === 'dr' ? 'out' : 'in'
      amountPaise = parsedAmt.paise
    }

    const parsedBal = parseDrCrAmount(cells[4])
    let balancePaise = null
    if (!parsedBal) {
      rowErrors.push(`Invalid balance "${String(cells[4] ?? '').trim()}"`)
    } else {
      balancePaise = parsedBal.tag === 'dr' ? -parsedBal.paise : parsedBal.paise
    }

    if (rowErrors.length > 0) {
      errors.push({ row: rec.row, message: rowErrors.join('; ') })
      continue
    }

    lines.push({ date, narration, ref, direction, amountPaise, balancePaise })
  }

  // Compact statements are exported newest-first; reverse to oldest-first.
  lines.reverse()

  return buildStatementResult('compact', lines, errors, null, null)
}

function parseLegacyStatement(parsedRecords, headerIndex) {
  const lines = []
  const errors = []
  let openingPaise = null
  let closingPaise = null

  for (let i = headerIndex + 1; i < parsedRecords.length; i += 1) {
    const rec = parsedRecords[i]
    if (rec.error) {
      errors.push({ row: rec.row, message: rec.error })
      continue
    }
    const cells = rec.cells
    if (isBlankRow(cells)) continue

    // Skip repeated mid-file page-break headers.
    const norm = normalizeHeaderCells(cells)
    if (matchesSignature(norm, HEADER_SIGNATURES.legacy)) continue

    if (cells.length < 7) {
      errors.push({ row: rec.row, message: `Expected 7 columns, got ${cells.length}` })
      continue
    }

    const particulars = normalizeNarration(cells[2])
    const upperParticulars = particulars.toUpperCase()

    if (upperParticulars === 'OPENING BALANCE') {
      const op = parseRupeesToPaise(cells[6])
      if (op === null) {
        errors.push({ row: rec.row, message: `Invalid opening balance "${String(cells[6] ?? '').trim()}"` })
      } else {
        openingPaise = op
      }
      continue
    }

    if (upperParticulars === 'CLOSING BALANCE') {
      const cl = parseRupeesToPaise(cells[6])
      if (cl === null) {
        errors.push({ row: rec.row, message: `Invalid closing balance "${String(cells[6] ?? '').trim()}"` })
      } else {
        closingPaise = cl
      }
      continue
    }

    if (upperParticulars === 'TOTAL') {
      continue
    }

    const rowErrors = []
    const valueDateRaw = String(cells[1] ?? '').trim()
    const tranDateRaw = String(cells[0] ?? '').trim()
    const effectiveDateRaw = valueDateRaw !== '' ? valueDateRaw : tranDateRaw
    const date = parseLegacyDate(effectiveDateRaw)
    if (!date) rowErrors.push(`Invalid date "${effectiveDateRaw}"`)

    const ref = String(cells[3] ?? '').trim()

    const drRaw = String(cells[4] ?? '').trim()
    const crRaw = String(cells[5] ?? '').trim()
    const drPaise = drRaw === '' ? 0 : parseRupeesToPaise(drRaw)
    const crPaise = crRaw === '' ? 0 : parseRupeesToPaise(crRaw)

    let direction = null
    let amountPaise = null
    if (drPaise === null || drPaise < 0) {
      rowErrors.push(`Invalid debit amount "${drRaw}"`)
    } else if (crPaise === null || crPaise < 0) {
      rowErrors.push(`Invalid credit amount "${crRaw}"`)
    } else if (drPaise > 0 && crPaise > 0) {
      rowErrors.push('Row cannot have both debit and credit amounts')
    } else if (drPaise === 0 && crPaise === 0) {
      rowErrors.push('Row must have either a debit or credit amount greater than zero')
    } else if (drPaise > 0) {
      direction = 'out'
      amountPaise = drPaise
    } else {
      direction = 'in'
      amountPaise = crPaise
    }

    const balancePaise = parseRupeesToPaise(cells[6])
    if (balancePaise === null) {
      rowErrors.push(`Invalid balance "${String(cells[6] ?? '').trim()}"`)
    }

    if (rowErrors.length > 0) {
      errors.push({ row: rec.row, message: rowErrors.join('; ') })
      continue
    }

    lines.push({ date, narration: particulars, ref, direction, amountPaise, balancePaise })
  }

  return buildStatementResult('legacy', lines, errors, openingPaise, closingPaise)
}

/**
 * Parse a bank statement CSV in "detailed", "compact", or "legacy" format.
 */
export function parseStatement(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    return {
      format: null,
      openingBalance: '0.00',
      closingBalance: '0.00',
      isBalanced: false,
      difference: '0.00',
      lines: [],
      errors: [{ row: 1, message: 'Statement file is empty' }],
    }
  }

  const rawRecords = splitCsvRecords(text)
  const parsedRecords = rawRecords.map(rec => ({
    row: rec.row,
    ...parseCsvLine(rec),
  }))

  const { format, headerIndex } = detectFormat(parsedRecords)
  if (!format) {
    return {
      format: null,
      openingBalance: '0.00',
      closingBalance: '0.00',
      isBalanced: false,
      difference: '0.00',
      lines: [],
      errors: [{ row: 1, message: 'Unrecognized bank statement format' }],
    }
  }

  if (format === 'detailed') return parseDetailedStatement(parsedRecords, headerIndex)
  if (format === 'compact') return parseCompactStatement(parsedRecords, headerIndex)
  return parseLegacyStatement(parsedRecords, headerIndex)
}

function transactionEqualityKey(line) {
  const paise = parseRupeesToPaise(line.amount)
  return `${line.date}|${line.direction}|${paise === null ? String(line.amount) : paise}|${normalizeRef(line.ref)}|${narrationKey(line.narration)}`
}

/**
 * Return incoming line objects not already present in existingLines, preserving
 * original order and legitimate duplicate counts (multiset subtraction).
 */
export function selectNewLines(existingLines, incomingLines) {
  const counts = new Map()
  for (const existing of existingLines || []) {
    const key = transactionEqualityKey(existing)
    counts.set(key, (counts.get(key) || 0) + 1)
  }

  const result = []
  for (const incoming of incomingLines || []) {
    const key = transactionEqualityKey(incoming)
    const remaining = counts.get(key) || 0
    if (remaining > 0) {
      counts.set(key, remaining - 1)
    } else {
      result.push(incoming)
    }
  }
  return result
}

function compareStringId(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function pickBestCandidate(candidates) {
  if (candidates.length === 0) return null
  candidates.sort((a, b) => {
    if (a.gap !== b.gap) return a.gap - b.gap
    if (a.item.date !== b.item.date) return compareStringId(a.item.date, b.item.date)
    return compareStringId(a.item.id, b.item.id)
  })
  return candidates[0].item
}

/**
 * Automatically propose 1-to-1 matches between bank lines and posted book entries.
 * Pass 1 ("reference"): same normalized non-empty ref, gap <= 30 days.
 * Pass 2 ("amount_date"): remaining lines, gap <= 3 days, excluding differing non-empty refs.
 */
export function autoMatch(bankLines, bookEntries) {
  const normalizedLines = (bankLines || [])
    .map((line, index) => ({
      id: line.id,
      date: line.date,
      direction: line.direction,
      paise: parseRupeesToPaise(line.amount),
      refNorm: normalizeRef(line.ref),
      index,
    }))
    .filter(line => line.paise !== null)
    .sort((a, b) => {
      if (a.date !== b.date) return compareStringId(a.date, b.date)
      return a.index - b.index
    })

  const normalizedEntries = (bookEntries || [])
    .filter(entry => entry.status === 'posted')
    .map(entry => ({
      id: entry.id,
      date: toISTDate(entry.postedAt),
      direction: entry.type === 'debit' ? 'in' : 'out',
      paise: parseRupeesToPaise(entry.amount),
      refNorm: normalizeRef(entry.chequeNo),
    }))
    .filter(entry => entry.paise !== null)

  const usedLineIds = new Set()
  const usedEntryIds = new Set()
  const matches = []

  // Pass 1: reference rule across ALL bank lines first.
  for (const line of normalizedLines) {
    if (!line.refNorm) continue
    const candidates = []
    for (const entry of normalizedEntries) {
      if (usedEntryIds.has(entry.id)) continue
      if (entry.direction !== line.direction || entry.paise !== line.paise) continue
      if (entry.refNorm !== line.refNorm) continue
      const gap = diffCalendarDays(line.date, entry.date)
      if (gap <= 30) {
        candidates.push({ item: entry, gap })
      }
    }
    const best = pickBestCandidate(candidates)
    if (best) {
      usedLineIds.add(line.id)
      usedEntryIds.add(best.id)
      matches.push({ bankLineId: line.id, bookEntryId: best.id, rule: 'reference' })
    }
  }

  // Pass 2: amount and date rule for remaining unmatched bank lines.
  for (const line of normalizedLines) {
    if (usedLineIds.has(line.id)) continue
    const candidates = []
    for (const entry of normalizedEntries) {
      if (usedEntryIds.has(entry.id)) continue
      if (entry.direction !== line.direction || entry.paise !== line.paise) continue
      if (line.refNorm && entry.refNorm && line.refNorm !== entry.refNorm) continue
      const gap = diffCalendarDays(line.date, entry.date)
      if (gap <= 3) {
        candidates.push({ item: entry, gap })
      }
    }
    const best = pickBestCandidate(candidates)
    if (best) {
      usedLineIds.add(line.id)
      usedEntryIds.add(best.id)
      matches.push({ bankLineId: line.id, bookEntryId: best.id, rule: 'amount_date' })
    }
  }

  return matches
}

/**
 * Compute both the 8-field BRS summary and the underlying drill-down items
 * from a single clearance pass so UI totals and drawers can never disagree.
 */
export function analyzeReconciliation({
  asOn,
  openingBookBalance,
  bankClosingBalance,
  bookEntries = [],
  bankLines = [],
  matches = [],
}) {
  const openingPaise = parseRupeesToPaise(openingBookBalance) ?? 0
  const bankClosingPaise = parseRupeesToPaise(bankClosingBalance) ?? 0

  const lineDateById = new Map()
  for (const line of bankLines) {
    lineDateById.set(line.id, line.date)
  }

  const entryDateById = new Map()
  for (const entry of bookEntries) {
    entryDateById.set(entry.id, toISTDate(entry.postedAt))
  }

  // Build connected components of match pairs so 1-to-many / many-to-1 groups
  // are cleared only when EVERY member in the group is dated on or before asOn.
  const adjacency = new Map()
  const addEdge = (a, b) => {
    if (!adjacency.has(a)) adjacency.set(a, [])
    if (!adjacency.has(b)) adjacency.set(b, [])
    adjacency.get(a).push(b)
    adjacency.get(b).push(a)
  }

  for (const pair of matches) {
    addEdge(`L:${pair.bankLineId}`, `E:${pair.bookEntryId}`)
  }

  const visited = new Set()
  const clearedLineIds = new Set()
  const clearedEntryIds = new Set()

  for (const startNode of adjacency.keys()) {
    if (visited.has(startNode)) continue
    const queue = [startNode]
    const component = []
    visited.add(startNode)

    while (queue.length > 0) {
      const node = queue.shift()
      component.push(node)
      for (const neighbor of adjacency.get(node)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          queue.push(neighbor)
        }
      }
    }

    const allOnOrBefore = component.every(node => {
      const isLine = node.startsWith('L:')
      const id = node.slice(2)
      const date = isLine ? lineDateById.get(id) : entryDateById.get(id)
      return Boolean(date && date <= asOn)
    })

    if (allOnOrBefore) {
      for (const node of component) {
        const id = node.slice(2)
        if (node.startsWith('L:')) clearedLineIds.add(id)
        else clearedEntryIds.add(id)
      }
    }
  }

  let postedDebits = 0
  let postedCredits = 0
  let issuedNotPresentedPaise = 0
  let depositsNotCreditedPaise = 0
  const issuedNotPresented = []
  const depositsNotCredited = []

  for (const entry of bookEntries) {
    if (entry.status !== 'posted') continue
    const entryDate = entryDateById.get(entry.id)
    if (!entryDate || entryDate > asOn) continue

    const paise = parseRupeesToPaise(entry.amount) ?? 0
    if (entry.type === 'debit') postedDebits += paise
    else if (entry.type === 'credit') postedCredits += paise

    if (!clearedEntryIds.has(entry.id)) {
      if (entry.type === 'credit') {
        issuedNotPresentedPaise += paise
        issuedNotPresented.push(entry)
      } else if (entry.type === 'debit') {
        depositsNotCreditedPaise += paise
        depositsNotCredited.push(entry)
      }
    }
  }

  let creditedByBankOnlyPaise = 0
  let debitedByBankOnlyPaise = 0
  const creditedByBankOnly = []
  const debitedByBankOnly = []

  for (const line of bankLines) {
    if (!line.date || line.date > asOn) continue
    const paise = parseRupeesToPaise(line.amount) ?? 0
    if (!clearedLineIds.has(line.id)) {
      if (line.direction === 'in') {
        creditedByBankOnlyPaise += paise
        creditedByBankOnly.push(line)
      } else if (line.direction === 'out') {
        debitedByBankOnlyPaise += paise
        debitedByBankOnly.push(line)
      }
    }
  }

  const bookBalancePaise = openingPaise + postedDebits - postedCredits
  const adjustedBankBalancePaise =
    bookBalancePaise +
    issuedNotPresentedPaise -
    depositsNotCreditedPaise +
    creditedByBankOnlyPaise -
    debitedByBankOnlyPaise
  const differencePaise = bankClosingPaise - adjustedBankBalancePaise

  return {
    summary: {
      bookBalance: formatPaise(bookBalancePaise),
      issuedNotPresented: formatPaise(issuedNotPresentedPaise),
      depositsNotCredited: formatPaise(depositsNotCreditedPaise),
      creditedByBankOnly: formatPaise(creditedByBankOnlyPaise),
      debitedByBankOnly: formatPaise(debitedByBankOnlyPaise),
      adjustedBankBalance: formatPaise(adjustedBankBalancePaise),
      bankBalance: formatPaise(bankClosingPaise),
      difference: formatPaise(differencePaise),
    },
    items: {
      issuedNotPresented,
      depositsNotCredited,
      creditedByBankOnly,
      debitedByBankOnly,
    },
  }
}

/**
 * Compute the 8-field bank reconciliation statement as of input.asOn.
 */
export function reconcile(input) {
  return analyzeReconciliation(input).summary
}
