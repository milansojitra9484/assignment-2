import { useMemo, useState } from 'react'
import { AlertTriangle, FileDown, Printer, X } from 'lucide-react'
import { analyzeReconciliation } from '../reconciliation.js'
import { useReconStore } from '../store/useReconStore.js'
import { formatDisplayDate, isISODate, toISTDate } from '../utils/dates.js'
import { formatINR, formatPaise, parseRupeesToPaise } from '../utils/money.js'
import { Pagination } from './Pagination.jsx'
import { usePagination } from '../hooks/usePagination.js'

const DRILLDOWN_LABELS = {
  issuedNotPresented: 'Issued, Not Presented (Book Credits)',
  depositsNotCredited: 'Deposits, Not Credited (Book Debits)',
  creditedByBankOnly: 'Credited by Bank Only',
  debitedByBankOnly: 'Debited by Bank Only',
}

export function StatementView() {
  const account = useReconStore(s => s.account)
  const bookEntries = useReconStore(s => s.bookEntries)
  const bankLines = useReconStore(s => s.bankLines)
  const matches = useReconStore(s => s.matches)
  const pendingChanges = useReconStore(s => s.pendingChanges)
  const latestImportPeriod = useReconStore(s => s.latestImportPeriod)
  const brsAsOn = useReconStore(s => s.brsAsOn)
  const brsBankBalance = useReconStore(s => s.brsBankBalance)
  const setBrsAsOn = useReconStore(s => s.setBrsAsOn)
  const setBrsBankBalance = useReconStore(s => s.setBrsBankBalance)

  const [drilldownKey, setDrilldownKey] = useState(null)
  const [showPdfPreview, setShowPdfPreview] = useState(false)
  const [dateCleared, setDateCleared] = useState(false)

  const todayIST = toISTDate(new Date().toISOString())
  const selectedAsOn = dateCleared && !brsAsOn ? '' : brsAsOn || '2026-04-30'
  const isValidDate = isISODate(selectedAsOn)
  const isBeforeOpening = Boolean(
    isValidDate && account?.openingDate && selectedAsOn < account.openingDate,
  )
  const isFutureDate = Boolean(isValidDate && selectedAsOn > todayIST)

  const bankCoverage = useMemo(() => {
    if (bankLines.length === 0) return null
    let minDate = ''
    let maxDate = ''
    for (const line of bankLines) {
      if (!line.date) continue
      if (!minDate || line.date < minDate) minDate = line.date
      if (!maxDate || line.date > maxDate) maxDate = line.date
    }
    if (!minDate || !maxDate) return null
    const end =
      latestImportPeriod?.to && latestImportPeriod.to > maxDate
        ? latestImportPeriod.to
        : maxDate
    return { start: minDate, end }
  }, [bankLines, latestImportPeriod])

  const bookCoverage = useMemo(() => {
    let minDate = ''
    let maxDate = ''
    for (const entry of bookEntries) {
      if (entry.status !== 'posted') continue
      const d = toISTDate(entry.postedAt)
      if (!minDate || d < minDate) minDate = d
      if (!maxDate || d > maxDate) maxDate = d
    }
    if (!minDate || !maxDate) return null
    return { start: minDate, end: maxDate }
  }, [bookEntries])

  const isOutsideBankCoverage = Boolean(
    isValidDate &&
      bankCoverage &&
      (selectedAsOn < bankCoverage.start || selectedAsOn > bankCoverage.end),
  )

  const isOutsideBookCoverage = Boolean(
    isValidDate &&
      !bankCoverage &&
      bookCoverage &&
      (selectedAsOn < bookCoverage.start || selectedAsOn > bookCoverage.end),
  )

  const hasDataForSelectedDate = useMemo(() => {
    if (!isValidDate) return false
    if (bankCoverage) {
      return selectedAsOn >= bankCoverage.start && selectedAsOn <= bankCoverage.end
    }
    if (!bookCoverage) return false
    return selectedAsOn >= bookCoverage.start && selectedAsOn <= bookCoverage.end
  }, [isValidDate, bankCoverage, bookCoverage, selectedAsOn])

  const trimmedBalance = String(brsBankBalance ?? '').trim()
  const effectiveBalanceStr = trimmedBalance === '' ? '0.00' : trimmedBalance
  const parsedBalancePaise = parseRupeesToPaise(effectiveBalanceStr)
  const isBalanceInvalid = parsedBalancePaise === null

  let unavailableReason = ''
  if (!account) {
    unavailableReason = 'Bank account data is not loaded yet.'
  } else if (!isValidDate) {
    unavailableReason = 'Select a valid As On date to view reconciliation values.'
  } else if (isBeforeOpening) {
    unavailableReason = `No data available before account opening date (${formatDisplayDate(account.openingDate)}).`
  } else if (isFutureDate) {
    unavailableReason = `No data available for future date ${formatDisplayDate(selectedAsOn)}.`
  } else if (isOutsideBankCoverage) {
    unavailableReason = `No bank statement data available for ${formatDisplayDate(selectedAsOn)} (imported statements cover ${formatDisplayDate(bankCoverage.start)} – ${formatDisplayDate(bankCoverage.end)}).`
  } else if (isOutsideBookCoverage) {
    unavailableReason = `No data available for ${formatDisplayDate(selectedAsOn)} (available book records cover ${formatDisplayDate(bookCoverage.start)} – ${formatDisplayDate(bookCoverage.end)}).`
  } else if (!hasDataForSelectedDate) {
    unavailableReason = `No transaction data available for ${formatDisplayDate(selectedAsOn)}.`
  } else if (isBalanceInvalid) {
    unavailableReason = 'Enter a valid numeric bank closing balance.'
  }

  // Saved matches ONLY — flatten [{ bankLineId, bookEntryId }] pairs.
  const savedMatchPairs = useMemo(() => {
    const pairs = []
    for (const m of matches) {
      for (const bankLineId of m.bankLineIds) {
        for (const bookEntryId of m.bookEntryIds) {
          pairs.push({ bankLineId, bookEntryId })
        }
      }
    }
    return pairs
  }, [matches])

  const analysis = useMemo(() => {
    if (unavailableReason !== '' || parsedBalancePaise === null) return null
    return analyzeReconciliation({
      asOn: selectedAsOn,
      openingBookBalance: account.openingBalance,
      bankClosingBalance: formatPaise(parsedBalancePaise),
      bookEntries,
      bankLines,
      matches: savedMatchPairs,
    })
  }, [unavailableReason, parsedBalancePaise, selectedAsOn, account, bookEntries, bankLines, savedMatchPairs])

  const drilldownItems = drilldownKey && analysis ? analysis.items[drilldownKey] : []
  const drilldownPagination = usePagination(drilldownItems.length, {
    pageSize: 20,
    resetKey: drilldownKey,
  })
  const visibleDrilldownItems = drilldownItems.slice(
    drilldownPagination.start,
    drilldownPagination.end,
  )

  return (
    <section className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block text-xs font-medium text-slate-600">
            As On Date
            <input
              type="date"
              value={selectedAsOn}
              onChange={e => {
                setDateCleared(e.target.value === '')
                setBrsAsOn(e.target.value)
              }}
              className="mt-1 block rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Bank Closing Balance (₹)
            <input
              type="text"
              placeholder="e.g. 645726.88"
              value={brsBankBalance}
              onChange={e => setBrsBankBalance(e.target.value)}
              className="mt-1 block w-52 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={!analysis}
          onClick={() => setShowPdfPreview(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Printer className="h-4 w-4" />
          Print Statement
        </button>
      </div>

      {pendingChanges.length > 0 && (
        <div
          role="status"
          className="no-print flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Pending changes ({pendingChanges.length}) are not included in this statement. Save changes to include them.
          </span>
        </div>
      )}

      {isBalanceInvalid && (
        <div role="alert" className="no-print rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          Enter a valid numeric bank closing balance.
        </div>
      )}

      {unavailableReason && !isBalanceInvalid && (
        <div
          role="status"
          className="no-print flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-slate-500" />
          <span>{unavailableReason}</span>
        </div>
      )}

      <div className={`${showPdfPreview ? 'no-print ' : ''}overflow-hidden rounded-lg border border-slate-300 bg-white`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
              Bank Reconciliation Statement
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {account ? `${account.name} (${account.accountNumber})` : '—'} · As on{' '}
              <strong>{isValidDate ? formatDisplayDate(selectedAsOn) : '—'}</strong>
            </p>
          </div>
          {!analysis ? (
            <span className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
              No Data
            </span>
          ) : analysis.summary.difference === '0.00' ? (
            <span className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              Reconciled
            </span>
          ) : (
            <span className="rounded border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
              Not Matched · Diff {formatINR(analysis.summary.difference)}
            </span>
          )}
        </div>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <th className="px-6 py-2.5 text-left">Particulars</th>
              <th className="px-6 py-2.5 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            <Row
              label="Balance as per Company Books"
              value={analysis ? formatINR(analysis.summary.bookBalance) : '—'}
              bold
            />
            <ClickableRow
              label="Add: Cheques / Payments Issued, Not Presented"
              value={analysis ? formatINR(analysis.summary.issuedNotPresented) : '—'}
              count={analysis ? analysis.items.issuedNotPresented.length : null}
              disabled={!analysis}
              onClick={() => setDrilldownKey('issuedNotPresented')}
            />
            <ClickableRow
              label="Less: Deposits / Receipts Not Credited"
              value={analysis ? formatINR(analysis.summary.depositsNotCredited) : '—'}
              count={analysis ? analysis.items.depositsNotCredited.length : null}
              disabled={!analysis}
              onClick={() => setDrilldownKey('depositsNotCredited')}
            />
            <ClickableRow
              label="Add: Credited by Bank Only"
              value={analysis ? formatINR(analysis.summary.creditedByBankOnly) : '—'}
              count={analysis ? analysis.items.creditedByBankOnly.length : null}
              disabled={!analysis}
              onClick={() => setDrilldownKey('creditedByBankOnly')}
            />
            <ClickableRow
              label="Less: Debited by Bank Only"
              value={analysis ? formatINR(analysis.summary.debitedByBankOnly) : '—'}
              count={analysis ? analysis.items.debitedByBankOnly.length : null}
              disabled={!analysis}
              onClick={() => setDrilldownKey('debitedByBankOnly')}
            />
            <Row
              label="Adjusted Bank Balance"
              value={analysis ? formatINR(analysis.summary.adjustedBankBalance) : '—'}
              bold
            />
            <Row
              label="Balance as per Bank Statement"
              value={analysis ? formatINR(analysis.summary.bankBalance) : '—'}
              bold
            />
            <Row
              label="Difference (Bank − Adjusted)"
              value={analysis ? formatINR(analysis.summary.difference) : '—'}
              bold
              highlight={
                !analysis
                  ? 'text-slate-400'
                  : analysis.summary.difference === '0.00'
                    ? 'text-emerald-700'
                    : 'text-red-700'
              }
              doubleBorder
            />
          </tbody>
        </table>
      </div>

      {showPdfPreview && analysis && (
        <PdfStatementPreviewModal
          account={account}
          asOn={selectedAsOn}
          todayIST={todayIST}
          analysis={analysis}
          pendingCount={pendingChanges.length}
          onClose={() => setShowPdfPreview(false)}
        />
      )}

      {drilldownKey && analysis && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={DRILLDOWN_LABELS[drilldownKey]}
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-semibold text-slate-900">
                {DRILLDOWN_LABELS[drilldownKey]} ({drilldownItems.length})
              </h3>
              <button
                type="button"
                aria-label="Close drilldown"
                onClick={() => setDrilldownKey(null)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-5 pt-5">
              {drilldownItems.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No items in this bucket.</p>
              ) : (
                visibleDrilldownItems.map(item => {
                  const date = item.postedAt ? toISTDate(item.postedAt) : item.date
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                      <div>
                        <div className="font-medium text-slate-900">{item.narration}</div>
                        <div className="text-xs text-slate-500">
                          {formatDisplayDate(date)} · {item.id}
                          {(item.chequeNo || item.ref) ? ` · Ref: ${item.chequeNo || item.ref}` : ''}
                        </div>
                      </div>
                      <div className="font-semibold text-slate-900">{formatINR(item.amount)}</div>
                    </div>
                  )
                })
              )}
              {drilldownItems.length > 0 && (
                <div className="sticky bottom-0 -mx-5 bg-white px-5 pt-5">
                  <Pagination
                    className="py-3"
                    {...drilldownPagination}
                    onPageChange={drilldownPagination.setPage}
                    onPageSizeChange={drilldownPagination.setPageSize}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function PdfStatementPreviewModal({
  account,
  asOn,
  todayIST,
  analysis,
  pendingCount,
  onClose,
}) {
  const schedules = [
    {
      title: 'A. Cheques / Payments Issued, Not Presented',
      items: analysis.items.issuedNotPresented,
      total: analysis.summary.issuedNotPresented,
    },
    {
      title: 'B. Deposits / Receipts Not Credited',
      items: analysis.items.depositsNotCredited,
      total: analysis.summary.depositsNotCredited,
    },
    {
      title: 'C. Credited by Bank Only',
      items: analysis.items.creditedByBankOnly,
      total: analysis.summary.creditedByBankOnly,
    },
    {
      title: 'D. Debited by Bank Only',
      items: analysis.items.debitedByBankOnly,
      total: analysis.summary.debitedByBankOnly,
    },
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bank Reconciliation Statement PDF Preview"
      className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="print-modal-frame flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl bg-slate-100 shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-300 bg-white px-5 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Bank Reconciliation Statement — PDF Preview
            </h3>
            <p className="text-xs text-slate-500">
              Formatted A4 statement ready to print or save as PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <FileDown className="h-3.5 w-3.5" />
              Save as PDF / Print
            </button>
            <button
              type="button"
              aria-label="Close PDF preview"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <article className="print-sheet mx-auto max-w-[794px] border border-slate-300 bg-white p-8 shadow-sm">
            {/* Bank-style letterhead */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                  Statement of Bank Reconciliation
                </p>
                <h1 className="mt-1 text-lg font-bold text-slate-900">{account.name}</h1>
                <p className="text-xs text-slate-600">
                  Account No: <strong>{account.accountNumber}</strong> · Currency: INR (₹) · IST (UTC+05:30)
                </p>
              </div>
              <div className="text-right text-xs">
                <div>
                  <span className="text-slate-500">As On Date:</span>{' '}
                  <strong className="text-slate-900">{formatDisplayDate(asOn)}</strong>
                </div>
                <div className="mt-0.5">
                  <span className="text-slate-500">Statement Date:</span>{' '}
                  <span className="text-slate-700">{formatDisplayDate(todayIST)}</span>
                </div>
                <div className="mt-2">
                  {analysis.summary.difference === '0.00' ? (
                    <span className="inline-block rounded border border-emerald-400 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold uppercase text-emerald-800">
                      Reconciled
                    </span>
                  ) : (
                    <span className="inline-block rounded border border-red-400 bg-red-50 px-2 py-0.5 text-[11px] font-bold uppercase text-red-800">
                      Not Matched · Diff {formatINR(analysis.summary.difference)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {pendingCount > 0 && (
              <p className="mt-3 border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                Note: {pendingCount} unsaved pending change(s) are excluded from this statement.
              </p>
            )}

            {/* Summary Accounting Table */}
            <table className="mt-5 w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                  <th className="border-b border-slate-300 px-4 py-2 text-left">Particulars</th>
                  <th className="border-b border-slate-300 px-4 py-2 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr className="bg-slate-50/70 font-semibold">
                  <td className="px-4 py-2">Balance as per Company Books</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.bookBalance)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 pl-8">
                    Add: Cheques / Payments Issued, Not Presented ({analysis.items.issuedNotPresented.length})
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.issuedNotPresented)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 pl-8">
                    Less: Deposits / Receipts Not Credited ({analysis.items.depositsNotCredited.length})
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.depositsNotCredited)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 pl-8">
                    Add: Credited by Bank Only ({analysis.items.creditedByBankOnly.length})
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.creditedByBankOnly)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 pl-8">
                    Less: Debited by Bank Only ({analysis.items.debitedByBankOnly.length})
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.debitedByBankOnly)}</td>
                </tr>
                <tr className="bg-slate-50/70 font-semibold">
                  <td className="px-4 py-2">Adjusted Bank Balance</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.adjustedBankBalance)}</td>
                </tr>
                <tr className="bg-slate-50/70 font-semibold">
                  <td className="px-4 py-2">Balance as per Bank Statement</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatINR(analysis.summary.bankBalance)}</td>
                </tr>
                <tr className="border-t-2 border-slate-800 bg-slate-50 font-bold">
                  <td className="px-4 py-2.5">Difference (Bank − Adjusted)</td>
                  <td
                    className={`px-4 py-2.5 text-right tabular-nums ${
                      analysis.summary.difference === '0.00' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatINR(analysis.summary.difference)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Supporting Unreconciled Schedules */}
            <div className="mt-6 space-y-4">
              <h2 className="border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wide text-slate-700">
                Supporting Unreconciled Item Schedules
              </h2>
              {schedules.map(sec => (
                <div key={sec.title} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>
                      {sec.title} ({sec.items.length})
                    </span>
                    <span className="tabular-nums">{formatINR(sec.total)}</span>
                  </div>
                  {sec.items.length === 0 ? (
                    <p className="text-[11px] italic text-slate-400">Nil</p>
                  ) : (
                    <table className="w-full border-collapse border border-slate-200 text-[11px]">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600">
                          <th className="border-b border-slate-200 px-2.5 py-1 text-left">Date</th>
                          <th className="border-b border-slate-200 px-2.5 py-1 text-left">ID / Ref</th>
                          <th className="border-b border-slate-200 px-2.5 py-1 text-left">Particulars</th>
                          <th className="border-b border-slate-200 px-2.5 py-1 text-right">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sec.items.map(item => {
                          const d = item.postedAt ? toISTDate(item.postedAt) : item.date
                          return (
                            <tr key={item.id}>
                              <td className="whitespace-nowrap px-2.5 py-1 tabular-nums text-slate-700">
                                {formatDisplayDate(d)}
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-1 text-slate-600">
                                {item.id}
                                {(item.chequeNo || item.ref) ? ` · ${item.chequeNo || item.ref}` : ''}
                              </td>
                              <td className="px-2.5 py-1 text-slate-900">{item.narration}</td>
                              <td className="whitespace-nowrap px-2.5 py-1 text-right font-medium tabular-nums text-slate-900">
                                {formatINR(item.amount)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>

            {/* Sign-off Footer */}
            <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-[11px] text-slate-600">
              <div>
                <div className="h-8 border-b border-dashed border-slate-300" />
                <p className="mt-1 font-medium">Prepared By (Accountant)</p>
              </div>
              <div>
                <div className="h-8 border-b border-dashed border-slate-300" />
                <p className="mt-1 font-medium">Verified By (Authorised Signatory)</p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, bold = false, highlight = '', doubleBorder = false }) {
  return (
    <tr className={`${bold ? 'bg-slate-50/70 font-semibold' : ''} ${doubleBorder ? 'border-b-4 border-double border-slate-300' : ''}`}>
      <td className="px-6 py-3 text-slate-800">{label}</td>
      <td className={`px-6 py-3 text-right tabular-nums ${highlight || 'text-slate-900'}`}>{value}</td>
    </tr>
  )
}

function ClickableRow({ label, value, count, disabled, onClick }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-6 py-3 pl-10">
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          className="text-left font-medium text-slate-800 underline decoration-slate-400 underline-offset-2 hover:text-slate-950 disabled:cursor-default disabled:no-underline disabled:text-slate-500"
        >
          {label} {count !== null ? `(${count})` : ''}
        </button>
      </td>
      <td className="px-6 py-3 text-right font-medium tabular-nums text-slate-900">{value}</td>
    </tr>
  )
}
