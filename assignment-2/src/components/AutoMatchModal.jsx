import { Check, CheckCheck, X } from 'lucide-react'
import { Pagination } from './Pagination.jsx'
import { usePagination } from '../hooks/usePagination.js'
import { formatDisplayDate } from '../utils/dates.js'
import { formatINR } from '../utils/money.js'

export function AutoMatchModal({
  proposals,
  onAccept,
  onReject,
  onAcceptAll,
  onClose,
}) {
  const pagination = usePagination(proposals.length, { pageSize: 10 })
  const visibleProposals = proposals.slice(pagination.start, pagination.end)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto-match proposals"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Auto-Match Proposals</h3>
            <p className="text-xs text-slate-500">
              {proposals.length} proposal(s) remaining. Accepted matches are added as pending changes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {proposals.length > 0 && (
              <button
                type="button"
                onClick={onAcceptAll}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Accept All ({proposals.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {proposals.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No auto-match proposals remaining.
            </p>
          ) : (
            <div className="space-y-3 pb-6">
              {visibleProposals.map(p => (
                <div
                  key={`${p.bankLineId}-${p.bookEntryId}`}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="grid flex-1 gap-3 sm:grid-cols-2">
                    <div className="text-xs">
                      <div className="font-semibold text-slate-500">
                        Bank Line ({formatDisplayDate(p.bankLine.date)})
                      </div>
                      <div className="mt-0.5 font-medium text-slate-900">
                        {p.bankLine.narration}
                      </div>
                      <div className="mt-0.5 text-slate-500">
                        {formatINR(p.bankLine.amount)} · Ref: {p.bankLine.ref || '—'}
                      </div>
                    </div>

                    <div className="text-xs">
                      <div className="font-semibold text-slate-500">
                        Book Entry ({formatDisplayDate(p.entryDate)})
                      </div>
                      <div className="mt-0.5 font-medium text-slate-900">
                        {p.bookEntry.narration}
                      </div>
                      <div className="mt-0.5 text-slate-500">
                        {formatINR(p.bookEntry.amount)} · Chq: {p.bookEntry.chequeNo || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {p.rule === 'reference' ? 'Reference' : 'Amount & Date'} ·{' '}
                      {p.gap === 0 ? 'Same day' : `${p.gap}d gap`}
                    </span>
                    <button
                      type="button"
                      aria-label={`Accept proposal ${p.bankLineId}`}
                      onClick={() => onAccept(p)}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      aria-label={`Reject proposal ${p.bankLineId}`}
                      onClick={() => onReject(p)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {proposals.length > 0 && (
            <div className="sticky bottom-0 border-t border-slate-100 -mx-6 bg-white px-6">
              <Pagination
                className="py-3"
                {...pagination}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
