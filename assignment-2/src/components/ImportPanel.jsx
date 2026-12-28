import { useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, CheckCircle2, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react'
import { parseStatement, selectNewLines } from '../reconciliation.js'
import { useReconStore } from '../store/useReconStore.js'
import { formatDisplayDate } from '../utils/dates.js'
import { formatINR, formatINRFromPaise, parseRupeesToPaise } from '../utils/money.js'
import { Pagination } from './Pagination.jsx'
import { usePagination } from '../hooks/usePagination.js'

function makeImportKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `imp-${crypto.randomUUID()}`
  }
  return `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function ImportPanel({ onGoToReconcile }) {
  const bankLines = useReconStore(s => s.bankLines)
  const bankDone = useReconStore(s => s.loadState.bankDone)
  const isImporting = useReconStore(s => s.isImporting)
  const importError = useReconStore(s => s.importError)
  const importSuccess = useReconStore(s => s.importSuccess)
  const importStatementLines = useReconStore(s => s.importStatementLines)
  const clearImportFeedback = useReconStore(s => s.clearImportFeedback)

  const [fileState, setFileState] = useState(null)

  const errors = fileState ? fileState.parsed.errors : []
  const errorsPagination = usePagination(errors.length, {
    pageSize: 10,
    resetKey: fileState?.importKey,
  })
  const visibleErrors = errors.slice(errorsPagination.start, errorsPagination.end)

  const handleFileChange = async event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    clearImportFeedback()
    const text = await file.text()
    const parsed = parseStatement(text)
    setFileState({
      fileName: file.name,
      parsed,
      importKey: makeImportKey(),
    })
  }

  const stats = useMemo(() => {
    if (!fileState) return null
    const { parsed } = fileState
    let inPaise = 0
    let outPaise = 0
    let minDate = ''
    let maxDate = ''

    for (const line of parsed.lines) {
      const paise = parseRupeesToPaise(line.amount) ?? 0
      if (line.direction === 'in') inPaise += paise
      else outPaise += paise
      if (!minDate || line.date < minDate) minDate = line.date
      if (!maxDate || line.date > maxDate) maxDate = line.date
    }

    const newLines =
      parsed.isBalanced && parsed.errors.length === 0
        ? selectNewLines(bankLines, parsed.lines)
        : []

    return {
      inPaise,
      outPaise,
      minDate,
      maxDate,
      newLines,
      existingCount: parsed.lines.length - newLines.length,
    }
  }, [fileState, bankLines])

  const canImport =
    bankDone &&
    Boolean(fileState?.parsed.isBalanced) &&
    fileState.parsed.errors.length === 0 &&
    Boolean(stats && stats.newLines.length > 0) &&
    !isImporting

  const handleImport = async () => {
    if (!canImport || !fileState || !stats) return
    await importStatementLines({
      importKey: fileState.importKey,
      fileName: fileState.fileName,
      lines: stats.newLines,
      period: { from: stats.minDate, to: stats.maxDate },
      closingBalance: fileState.parsed.closingBalance,
    })
  }

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Step 1: Import Bank Statement</h2>
            <p className="mt-1 text-sm text-slate-600">
              Upload a CSV bank statement in Detailed, Compact, or Legacy format.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            <span>Choose CSV File</span>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Upload bank statement CSV"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        {importSuccess && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>
                Imported <strong>{importSuccess.importedCount}</strong> new bank line(s) from{' '}
                <strong>{importSuccess.fileName}</strong>
                {importSuccess.replayed ? ' (replayed safely)' : ''}.
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToReconcile}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Go to Reconcile
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {importError && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>Import failed: {importError}</span>
            </div>
            <button
              type="button"
              onClick={handleImport}
              disabled={!canImport}
              className="inline-flex items-center gap-1 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Import
            </button>
          </div>
        )}
      </div>

      {fileState && stats && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-slate-600" />
              <div>
                <h3 className="font-semibold text-slate-900">{fileState.fileName}</h3>
                <p className="text-xs text-slate-500">
                  Detected format:{' '}
                  <span className="font-medium uppercase text-slate-800">
                    {fileState.parsed.format || 'Unknown'}
                  </span>
                </p>
              </div>
            </div>

            {fileState.parsed.isBalanced ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Balanced
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
                <AlertCircle className="h-3.5 w-3.5" />
                Import Blocked
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard
              label="Period"
              value={
                stats.minDate
                  ? `${formatDisplayDate(stats.minDate)} – ${formatDisplayDate(stats.maxDate)}`
                  : '—'
              }
            />
            <StatCard label="Opening Balance" value={formatINR(fileState.parsed.openingBalance) || '—'} />
            <StatCard label="Closing Balance" value={formatINR(fileState.parsed.closingBalance) || '—'} />
            <StatCard label="Money In" value={formatINRFromPaise(stats.inPaise)} />
            <StatCard label="Money Out" value={formatINRFromPaise(stats.outPaise)} />
            <StatCard label="Parsed Lines" value={String(fileState.parsed.lines.length)} />
          </div>

          {!fileState.parsed.isBalanced && fileState.parsed.difference !== '0.00' && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              Statement does not balance. Difference:{' '}
              <strong>{formatINR(fileState.parsed.difference)}</strong>
            </div>
          )}

          {fileState.parsed.errors.length > 0 && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <p className="font-semibold">
                Found {fileState.parsed.errors.length} error(s) in file:
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {visibleErrors.map((err, idx) => (
                  <li key={`${err.row}-${idx}`}>
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
              <Pagination
                className="border-t border-slate-200 px-5 py-2"
                {...errorsPagination}
                onPageChange={errorsPagination.setPage}
                onPageSizeChange={errorsPagination.setPageSize}
              />
            </div>
          )}

          {fileState.parsed.isBalanced && fileState.parsed.errors.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-sm text-slate-700">
                {!bankDone ? (
                  <span>Loading saved bank lines to check for duplicates...</span>
                ) : stats.newLines.length > 0 ? (
                  <span>
                    <strong>{stats.newLines.length}</strong> new line(s) to import
                    {stats.existingCount > 0
                      ? ` (${stats.existingCount} already imported and skipped)`
                      : ''}
                    .
                  </span>
                ) : (
                  <span>
                    No new lines to import — all {fileState.parsed.lines.length} lines are already saved.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleImport}
                disabled={!canImport}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting
                  ? 'Importing...'
                  : stats.newLines.length > 0
                    ? `Import ${stats.newLines.length} New Line${stats.newLines.length === 1 ? '' : 's'}`
                    : 'Nothing New to Import'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{value}</div>
    </div>
  )
}
