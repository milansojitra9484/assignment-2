import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { api, mockControl } from '../api/mockApi.js'
import {
  autoMatch,
  parseStatement,
  reconcile,
  selectNewLines,
} from '../reconciliation.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const EXTERNAL_STATEMENTS_DIR = path.resolve(__dirname, '../../../statements')
const FIXTURES_DIR = path.resolve(__dirname, './fixtures')
const STATEMENTS_DIR = fs.existsSync(EXTERNAL_STATEMENTS_DIR)
  ? EXTERNAL_STATEMENTS_DIR
  : FIXTURES_DIR

const DETAILED_SAMPLE = [
  'Northwind Bank Ltd.',
  'Statement of Account',
  'Account No.,XXXXXX4821',
  'Account Name,KAVERI HOME SUPPLIES',
  'Period,01/04/2026 to 30/04/2026',
  '',
  'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '01/04/2026,IMPS/DR/309547/Metro Packaging,309547976322,"23,283.00",,"2,21,717.00"',
  '01/04/2026,NEFT CR-Joshi Furnishings,NWBN2026040148526,,"46,626.84","2,68,343.84"',
  '10/04/2026,NEFT DR-Acme Logistics,000000000000,"10,000.00",,"2,58,343.84"',
  '12/04/2026,CHQ PAID-452-Sunrise Plastics,000000000452,"10,000.00",,"2,48,343.84"',
  '18/04/2026,"NEFT CR-Sharma Enterprises\nINV 2231, 2232",NWBN2026041881234,,"33,040.00","2,81,383.84"',
  '27/04/2026,UPI/DR/610045/Tea  Point,000000000000,120.00,,"2,81,263.84"',
  '27/04/2026,UPI/DR/610045/Tea  Point,000000000000,120.00,,"2,81,143.84"',
  '',
  'STATEMENT SUMMARY',
  'Opening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal',
  '"2,45,000.00",4,2,"43,523.00","79,666.84","2,81,143.84"',
].join('\n')

const COMPACT_SAMPLE = [
  'Txn Date,Description,Reference,Amount,Balance',
  '02-May-2026,NEFT CR-KHAN TRADERS,NWBN2026050257017,"30,639.06 Cr","3,11,782.90 Cr"',
  '27-Apr-2026,UPI/DR/610045/TEA POINT,,120.00 Dr,"2,81,143.84 Cr"',
  '27-Apr-2026,UPI/DR/610045/TEA POINT,,120.00 Dr,"2,81,263.84 Cr"',
].join('\n')

const LEGACY_SAMPLE = [
  'Tran Date,Value Date,Particulars,Cheque No,Debit,Credit,Balance',
  '01-06-26,01-06-26,OPENING BALANCE,,,,100000.00',
  '10-06-26,13-06-26,CLG CHQ DEP 778812 VERMA HARDWARE,778812,0.00,22500.00,122500.00',
  'Tran Date,Value Date,Particulars,Cheque No,Debit,Credit,Balance',
  '15-06-26,,NEFT DR-BLANK VALUE DATE   ,000460,9000.00,0.00,113500.00',
  '30-06-26,30-06-26,CLOSING BALANCE,,,,113500.00',
  ',,TOTAL,,9000.00,22500.00,',
].join('\r\n')

describe('parseStatement', () => {
  it('parses detailed format including multiline narration and preserves raw refs', () => {
    const res = parseStatement(DETAILED_SAMPLE)
    expect(res.format).toBe('detailed')
    expect(res.isBalanced).toBe(true)
    expect(res.difference).toBe('0.00')
    expect(res.openingBalance).toBe('245000.00')
    expect(res.closingBalance).toBe('281143.84')
    expect(res.errors).toEqual([])
    expect(res.lines).toHaveLength(7)
    expect(res.lines[2].ref).toBe('000000000000')
    expect(res.lines[4].narration).toBe('NEFT CR-Sharma Enterprises INV 2231, 2232')
    expect(res.lines[4].amount).toBe('33040.00')
    expect(res.lines[4].direction).toBe('in')
  })

  it('parses compact format oldest-first and derives opening balance', () => {
    const res = parseStatement(COMPACT_SAMPLE)
    expect(res.format).toBe('compact')
    expect(res.isBalanced).toBe(true)
    expect(res.difference).toBe('0.00')
    expect(res.openingBalance).toBe('281383.84')
    expect(res.closingBalance).toBe('311782.90')
    expect(res.lines.map(l => l.date)).toEqual(['2026-04-27', '2026-04-27', '2026-05-02'])
  })

  it('supports overdrawn Dr balances in compact format', () => {
    const csv = [
      'Txn Date,Description,Reference,Amount,Balance',
      '02-May-2026,BANK CHARGES,,500.00 Dr,"500.00 Dr"',
    ].join('\n')
    const res = parseStatement(csv)
    expect(res.format).toBe('compact')
    expect(res.openingBalance).toBe('0.00')
    expect(res.closingBalance).toBe('-500.00')
    expect(res.isBalanced).toBe(true)
  })

  it('parses legacy CRLF format, skips repeated headers/totals, and prefers Value Date', () => {
    const res = parseStatement(LEGACY_SAMPLE)
    expect(res.format).toBe('legacy')
    expect(res.isBalanced).toBe(true)
    expect(res.errors).toEqual([])
    expect(res.openingBalance).toBe('100000.00')
    expect(res.closingBalance).toBe('113500.00')
    expect(res.lines).toHaveLength(2)
    // Uses Value Date 13-06-26 instead of Tran Date 10-06-26
    expect(res.lines[0].date).toBe('2026-06-13')
    // Falls back to Tran Date 15-06-26 when Value Date is blank
    expect(res.lines[1].date).toBe('2026-06-15')
    expect(res.lines[1].narration).toBe('NEFT DR-BLANK VALUE DATE')
  })

  it('reports every faulty row using exact 1-based physical line numbers after multiline cells', () => {
    const csv = [
      'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      '01/04/2026,"Line A\nLine B",1,100.00,,900.00',
      '32/04/2026,Bad Date,2,50.00,,850.00',
      '03/04/2026,Both Sides,3,10.00,20.00,860.00',
    ].join('\n')
    const res = parseStatement(csv)
    expect(res.isBalanced).toBe(false)
    expect(res.errors.map(e => e.row)).toEqual([4, 5])
  })

  it('flags unbalanced statement with exact difference', () => {
    const csv = [
      'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      '01/04/2026,Test,1,100.00,,950.00',
      '',
      'STATEMENT SUMMARY',
      'Opening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal',
      '1000.00,1,0,100.00,0.00,950.00',
    ].join('\n')
    const res = parseStatement(csv)
    expect(res.isBalanced).toBe(false)
    expect(res.difference).toBe('50.00')
    expect(res.errors).toEqual([])
  })

  it('returns null format with an error for unrecognized or empty files', () => {
    expect(parseStatement('').format).toBeNull()
    const unknown = parseStatement('ColA,ColB\n1,2')
    expect(unknown.format).toBeNull()
    expect(unknown.isBalanced).toBe(false)
    expect(unknown.errors).toHaveLength(1)
  })
})

describe('selectNewLines', () => {
  it('deduplicates across formats ignoring narration case/spaces and zero placeholder refs', () => {
    const existing = [
      { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '000000000000', narration: 'UPI/DR/610045/Tea  Point' },
      { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '000000000000', narration: 'UPI/DR/610045/Tea  Point' },
    ]
    const incoming1 = { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '', narration: 'UPI/DR/610045/TEA POINT' }
    const incoming2 = { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '', narration: 'UPI/DR/610045/TEA POINT' }
    const incoming3 = { date: '2026-05-02', direction: 'in', amount: '30639.06', ref: 'NWBN2026050257017', narration: 'NEFT CR-KHAN TRADERS' }

    const result = selectNewLines(existing, [incoming1, incoming2, incoming3])
    expect(result).toHaveLength(1)
    expect(result[0]).toBe(incoming3)
  })

  it('preserves multiset counts for legitimate duplicate rows', () => {
    const existingOne = [
      { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '', narration: 'Tea Point' },
    ]
    const incA = { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '', narration: 'Tea Point' }
    const incB = { date: '2026-04-27', direction: 'out', amount: '120.00', ref: '', narration: 'Tea Point' }

    expect(selectNewLines([], [incA, incB])).toEqual([incA, incB])
    expect(selectNewLines(existingOne, [incA, incB])).toEqual([incB])
  })
})

describe('autoMatch', () => {
  it('runs reference rule across all lines before amount_date (CHQ 452 lock case)', () => {
    const bankLines = [
      { id: 'BL-1', date: '2026-04-10', direction: 'out', amount: '10000.00', ref: '000000000000' },
      { id: 'BL-2', date: '2026-04-12', direction: 'out', amount: '10000.00', ref: '000000000452' },
    ]
    const bookEntries = [
      { id: 'BE-0012', postedAt: '2026-04-10T06:35:00Z', type: 'credit', amount: '10000.00', chequeNo: 'CHQ 452', status: 'posted' },
      { id: 'BE-0017', postedAt: '2026-04-13T10:50:00Z', type: 'credit', amount: '10000.00', chequeNo: null, status: 'posted' },
    ]
    const result = autoMatch(bankLines, bookEntries)
    expect(result).toEqual([
      { bankLineId: 'BL-2', bookEntryId: 'BE-0012', rule: 'reference' },
      { bankLineId: 'BL-1', bookEntryId: 'BE-0017', rule: 'amount_date' },
    ])
  })

  it('excludes differing non-empty references on amount_date rule (460 vs 461)', () => {
    const bankLines = [
      { id: 'BL-1', date: '2026-06-22', direction: 'out', amount: '9000.00', ref: '000460' },
    ]
    const bookEntries = [
      { id: 'BE-0122', postedAt: '2026-06-21T09:30:00Z', type: 'credit', amount: '9000.00', chequeNo: '461', status: 'posted' },
    ]
    expect(autoMatch(bankLines, bookEntries)).toEqual([])
  })

  it('respects 30-day reference and 3-day amount_date boundaries and ignores non-posted entries', () => {
    const bankLines = [
      { id: 'BL-R30', date: '2026-05-01', direction: 'out', amount: '500.00', ref: '101' },
      { id: 'BL-R31', date: '2026-05-02', direction: 'out', amount: '600.00', ref: '102' },
      { id: 'BL-A4', date: '2026-05-05', direction: 'in', amount: '700.00', ref: '' },
      { id: 'BL-DRAFT', date: '2026-06-30', direction: 'in', amount: '1842.00', ref: '' },
    ]
    const bookEntries = [
      { id: 'BE-R30', postedAt: '2026-04-01T06:00:00Z', type: 'credit', amount: '500.00', chequeNo: '0101', status: 'posted' },
      { id: 'BE-R31', postedAt: '2026-04-01T06:00:00Z', type: 'credit', amount: '600.00', chequeNo: '102', status: 'posted' },
      { id: 'BE-A4', postedAt: '2026-05-01T06:00:00Z', type: 'debit', amount: '700.00', chequeNo: null, status: 'posted' },
      { id: 'BE-0129', postedAt: '2026-06-28T07:00:00Z', type: 'debit', amount: '1842.00', chequeNo: null, status: 'draft' },
    ]
    expect(autoMatch(bankLines, bookEntries)).toEqual([
      { bankLineId: 'BL-R30', bookEntryId: 'BE-R30', rule: 'reference' },
    ])
  })

  it('applies tie-breakers: smallest gap, earliest IST entry date, smallest string id', () => {
    const bankLines = [
      { id: 'BL-1', date: '2026-04-10', direction: 'in', amount: '1000', ref: '' },
    ]
    const bookEntries = [
      { id: 'BE-9', postedAt: '2026-04-11T06:00:00Z', type: 'debit', amount: '1000.00', chequeNo: null, status: 'posted' },
      { id: 'BE-10', postedAt: '2026-04-09T06:00:00Z', type: 'debit', amount: '1000.00', chequeNo: null, status: 'posted' },
      { id: 'BE-2', postedAt: '2026-04-09T06:00:00Z', type: 'debit', amount: '1000.00', chequeNo: null, status: 'posted' },
    ]
    // Tie on gap=1 and date=2026-04-09; code-unit string order puts "BE-10" < "BE-2"
    expect(autoMatch(bankLines, bookEntries)).toEqual([
      { bankLineId: 'BL-1', bookEntryId: 'BE-10', rule: 'amount_date' },
    ])
  })
})

describe('reconcile', () => {
  it('treats connected match components as uncleared if any member is after asOn (IST rollover)', () => {
    const bookEntries = [
      { id: 'BE-0045', postedAt: '2026-04-28T06:00:00Z', type: 'debit', amount: '5000.00', status: 'posted' },
      { id: 'BE-0047', postedAt: '2026-04-29T08:30:00Z', type: 'debit', amount: '6000.00', status: 'posted' },
      // 2026-04-30T19:00:00Z is 2026-05-01 00:30 IST
      { id: 'BE-0048', postedAt: '2026-04-30T19:00:00Z', type: 'debit', amount: '4000', status: 'posted' },
      { id: 'BE-DRAFT', postedAt: '2026-04-20T06:00:00Z', type: 'debit', amount: '999.00', status: 'draft' },
    ]
    const bankLines = [
      { id: 'BL-GUPTA', date: '2026-04-30', direction: 'in', amount: '15000.00' },
    ]
    const matches = [
      { bankLineId: 'BL-GUPTA', bookEntryId: 'BE-0045' },
      { bankLineId: 'BL-GUPTA', bookEntryId: 'BE-0047' },
      { bankLineId: 'BL-GUPTA', bookEntryId: 'BE-0048' },
    ]

    const apr30 = reconcile({
      asOn: '2026-04-30',
      openingBookBalance: '100000.00',
      bankClosingBalance: '115000.00',
      bookEntries,
      bankLines,
      matches,
    })
    expect(apr30).toEqual({
      bookBalance: '111000.00',
      issuedNotPresented: '0.00',
      depositsNotCredited: '11000.00',
      creditedByBankOnly: '15000.00',
      debitedByBankOnly: '0.00',
      adjustedBankBalance: '115000.00',
      bankBalance: '115000.00',
      difference: '0.00',
    })

    // On May 1 IST, all 4 members are <= asOn so the entire match clears.
    const may01 = reconcile({
      asOn: '2026-05-01',
      openingBookBalance: '100000.00',
      bankClosingBalance: '115000.00',
      bookEntries,
      bankLines,
      matches,
    })
    expect(may01.depositsNotCredited).toBe('0.00')
    expect(may01.creditedByBankOnly).toBe('0.00')
    expect(may01.bookBalance).toBe('115000.00')
    expect(may01.difference).toBe('0.00')
  })

  it('computes all four outstanding buckets and non-zero difference accurately', () => {
    const result = reconcile({
      asOn: '2026-04-30',
      openingBookBalance: '1000.00',
      bankClosingBalance: '1400.00',
      bookEntries: [
        { id: 'BE-1', postedAt: '2026-04-10T06:00:00Z', type: 'credit', amount: '200.00', status: 'posted' },
        { id: 'BE-2', postedAt: '2026-04-11T06:00:00Z', type: 'debit', amount: '150.00', status: 'posted' },
      ],
      bankLines: [
        { id: 'BL-1', date: '2026-04-20', direction: 'in', amount: '400.00' },
        { id: 'BL-2', date: '2026-04-21', direction: 'out', amount: '50.00' },
      ],
      matches: [],
    })
    // bookBalance = 1000 + 150 - 200 = 950
    // adjusted = 950 + 200 - 150 + 400 - 50 = 1350
    // difference = 1400 - 1350 = 50
    expect(result).toEqual({
      bookBalance: '950.00',
      issuedNotPresented: '200.00',
      depositsNotCredited: '150.00',
      creditedByBankOnly: '400.00',
      debitedByBankOnly: '50.00',
      adjustedBankBalance: '1350.00',
      bankBalance: '1400.00',
      difference: '50.00',
    })
  })
})

describe('provided statement files & mockApi integration', () => {
  it('parses all three provided CSV statements with exact chaining balances', () => {
    const detailed = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-04-detailed.csv'), 'utf8'),
    )
    const compact = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-04-25-to-05-31-compact.csv'), 'utf8'),
    )
    const legacy = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-06-legacy.csv'), 'utf8'),
    )

    expect(detailed.format).toBe('detailed')
    expect(detailed.isBalanced).toBe(true)
    expect(detailed.difference).toBe('0.00')
    expect(detailed.openingBalance).toBe('245000.00')
    expect(detailed.closingBalance).toBe('645726.88')
    expect(detailed.lines).toHaveLength(46)
    expect(detailed.errors).toEqual([])

    expect(compact.format).toBe('compact')
    expect(compact.isBalanced).toBe(true)
    expect(compact.difference).toBe('0.00')
    expect(compact.openingBalance).toBe('688668.92')
    expect(compact.closingBalance).toBe('1418572.45')
    expect(compact.lines).toHaveLength(51)
    expect(compact.errors).toEqual([])

    expect(legacy.format).toBe('legacy')
    expect(legacy.isBalanced).toBe(true)
    expect(legacy.difference).toBe('0.00')
    expect(legacy.openingBalance).toBe('1418572.45')
    expect(legacy.closingBalance).toBe('2040394.24')
    expect(legacy.lines).toHaveLength(43)
    expect(legacy.errors).toEqual([])
  })

  it('deduplicates overlapping detailed -> compact lines and auto-matches against mockApi book entries', async () => {
    mockControl.reset()
    mockControl.setAllLatency(0)

    const detailed = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-04-detailed.csv'), 'utf8'),
    )
    const compact = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-04-25-to-05-31-compact.csv'), 'utf8'),
    )
    const legacy = parseStatement(
      fs.readFileSync(path.join(STATEMENTS_DIR, 'northwind-2026-06-legacy.csv'), 'utf8'),
    )

    const newFromCompact = selectNewLines(detailed.lines, compact.lines)
    expect(newFromCompact.every(l => l.date >= '2026-05-01')).toBe(true)
    expect(newFromCompact).toHaveLength(41)

    const allIncoming = [...detailed.lines, ...newFromCompact, ...legacy.lines]
    const bankLines = allIncoming.map((line, i) => ({
      id: `BL-${String(i + 1).padStart(5, '0')}`,
      ...line,
    }))

    const bookEntries = []
    let cursor = null
    do {
      const page = await api.listBookEntries({ cursor, limit: 50 })
      bookEntries.push(...page.entries)
      cursor = page.nextCursor
    } while (cursor)

    expect(bookEntries).toHaveLength(134)

    const proposals = autoMatch(bankLines, bookEntries)
    const matchedLineIds = proposals.map(p => p.bankLineId)
    const matchedEntryIds = proposals.map(p => p.bookEntryId)

    // Strict 1-to-1 uniqueness
    expect(new Set(matchedLineIds).size).toBe(proposals.length)
    expect(new Set(matchedEntryIds).size).toBe(proposals.length)

    // Never matches cancelled BE-0021, draft BE-0129, or mismatched cheque BE-0122 (461 vs 460)
    expect(matchedEntryIds).not.toContain('BE-0021')
    expect(matchedEntryIds).not.toContain('BE-0129')
    expect(matchedEntryIds).not.toContain('BE-0122')
  })
})
