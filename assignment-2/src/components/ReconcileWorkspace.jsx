import { useMemo, useState } from 'react'
import { Link2, Unlink } from 'lucide-react'
import { autoMatch } from '../reconciliation.js'
import { useReconStore } from '../store/useReconStore.js'
import { diffCalendarDays, formatDisplayDate, toISTDate } from '../utils/dates.js'
import { formatINR, formatINRFromPaise, matchesAmountQuery, parseRupeesToPaise } from '../utils/money.js'
import { Pagination } from './Pagination.jsx'
import { usePagination } from '../hooks/usePagination.js'
import { AutoMatchModal } from './AutoMatchModal.jsx'

export function ReconcileWorkspace() {
  const bankLines = useReconStore(s => s.bankLines)
  const bookEntries = useReconStore(s => s.bookEntries)
  const matches = useReconStore(s => s.matches)
  const pendingChanges = useReconStore(s => s.pendingChanges)
  const filters = useReconStore(s => s.filters)
  const selectedLineIds = useReconStore(s => s.selectedLineIds)
  const selectedEntryIds = useReconStore(s => s.selectedEntryIds)

  const setFilters = useReconStore(s => s.setFilters)
  const toggleLineSelection = useReconStore(s => s.toggleLineSelection)
  const toggleEntrySelection = useReconStore(s => s.toggleEntrySelection)
  const clearSelection = useReconStore(s => s.clearSelection)
  const addPendingMatch = useReconStore(s => s.addPendingMatch)
  const addPendingMatches = useReconStore(s => s.addPendingMatches)
  const addPendingUnmatch = useReconStore(s => s.addPendingUnmatch)
  const removePendingChange = useReconStore(s => s.removePendingChange)

  const [proposals, setProposals] = useState(null)

  const lineById = useMemo(() => new Map(bankLines.map(l => [l.id, l])), [bankLines])
  const entryById = useMemo(() => new Map(bookEntries.map(e => [e.id, e])), [bookEntries])

  const pendingUnmatchIds = useMemo(
    () => new Set(pendingChanges.filter(c => c.type === 'unmatch').map(c => c.matchId)),
    [pendingChanges],
  )

  const pendingMatchedLineIds = useMemo(() => {
    const ids = new Set()
    for (const c of pendingChanges) {
      if (c.type === 'match') c.bankLineIds.forEach(id => ids.add(id))
    }
    return ids
  }, [pendingChanges])

  const pendingMatchedEntryIds = useMemo(() => {
    const ids = new Set()
    for (const c of pendingChanges) {
      if (c.type === 'match') c.bookEntryIds.forEach(id => ids.add(id))
    }
    return ids
  }, [pendingChanges])

  const unmatchedLines = useMemo(() => {
    return bankLines.filter(line => {
      const serverMatched = line.matchId && !pendingUnmatchIds.has(line.matchId)
      return !serverMatched && !pendingMatchedLineIds.has(line.id)
    })
  }, [bankLines, pendingUnmatchIds, pendingMatchedLineIds])

  const unmatchedEntries = useMemo(() => {
    return bookEntries.filter(entry => {
      if (entry.status !== 'posted') return false
      const serverMatched = entry.matchId && !pendingUnmatchIds.has(entry.matchId)
      return !serverMatched && !pendingMatchedEntryIds.has(entry.id)
    })
  }, [bookEntries, pendingUnmatchIds, pendingMatchedEntryIds])

  const filteredLines = useMemo(() => {
    return unmatchedLines.filter(line => {
      if (filters.dateFrom && line.date < filters.dateFrom) return false
      if (filters.dateTo && line.date > filters.dateTo) return false
      if (filters.direction !== 'all' && line.direction !== filters.direction) return false
      if (!matchesAmountQuery(line.amount, filters.amountQuery)) return false
      return true
    })
  }, [unmatchedLines, filters])

  const filteredEntries = useMemo(() => {
    return unmatchedEntries.filter(entry => {
      const istDate = toISTDate(entry.postedAt)
      const dir = entry.type === 'debit' ? 'in' : 'out'
      if (filters.dateFrom && istDate < filters.dateFrom) return false
      if (filters.dateTo && istDate > filters.dateTo) return false
      if (filters.direction !== 'all' && dir !== filters.direction) return false
      if (!matchesAmountQuery(entry.amount, filters.amountQuery)) return false
      return true
    })
  }, [unmatchedEntries, filters])

  const manualStats = useMemo(() => {
    const selLines = selectedLineIds.map(id => lineById.get(id)).filter(Boolean)
    const selEntries = selectedEntryIds.map(id => entryById.get(id)).filter(Boolean)

    const bankPaise = selLines.reduce((s, l) => s + (parseRupeesToPaise(l.amount) ?? 0), 0)
    const bookPaise = selEntries.reduce((s, e) => s + (parseRupeesToPaise(e.amount) ?? 0), 0)

    const directions = new Set([
      ...selLines.map(l => l.direction),
      ...selEntries.map(e => (e.type === 'debit' ? 'in' : 'out')),
    ])

    const isManyToMany = selLines.length > 1 && selEntries.length > 1
    const hasItems = selLines.length > 0 && selEntries.length > 0
    const directionsAgree = directions.size === 1
    const diffPaise = bankPaise - bookPaise

    return {
      selLines,
      selEntries,
      bankPaise,
      bookPaise,
      diffPaise,
      isManyToMany,
      directionsAgree,
      canMatch: hasItems && !isManyToMany && directionsAgree && diffPaise === 0,
    }
  }, [selectedLineIds, selectedEntryIds, lineById, entryById])

  const handleRunAutoMatch = () => {
    const raw = autoMatch(unmatchedLines, unmatchedEntries)
    const enriched = raw
      .map(p => {
        const bankLine = lineById.get(p.bankLineId)
        const bookEntry = entryById.get(p.bookEntryId)
        if (!bankLine || !bookEntry) return null
        const entryDate = toISTDate(bookEntry.postedAt)
        return {
          ...p,
          bankLine,
          bookEntry,
          entryDate,
          gap: diffCalendarDays(bankLine.date, entryDate),
        }
      })
      .filter(Boolean)
    setProposals(enriched)
  }

  const handleAcceptProposal = proposal => {
    addPendingMatch({
      bankLineIds: [proposal.bankLineId],
      bookEntryIds: [proposal.bookEntryId],
      source: 'auto',
    })
    setProposals(prev =>
      prev ? prev.filter(p => p.bankLineId !== proposal.bankLineId) : null,
    )
  }

  const handleRejectProposal = proposal => {
    setProposals(prev =>
      prev ? prev.filter(p => p.bankLineId !== proposal.bankLineId) : null,
    )
  }

  const handleAcceptAllProposals = () => {
    if (!proposals || proposals.length === 0) return
    addPendingMatches(
      proposals.map(p => ({
        bankLineIds: [p.bankLineId],
        bookEntryIds: [p.bookEntryId],
        source: 'auto',
      })),
    )
    setProposals(null)
  }

  const combinedMatchedList = useMemo(() => {
    const saved = matches.map(m => ({
      id: m.id,
      bankLineIds: m.bankLineIds,
      bookEntryIds: m.bookEntryIds,
      status: pendingUnmatchIds.has(m.id) ? 'pending_unmatch' : 'saved',
      pendingChangeId: pendingChanges.find(c => c.type === 'unmatch' && c.matchId === m.id)?.id,
    }))
    const pending = pendingChanges
      .filter(c => c.type === 'match')
      .map(c => ({
        id: c.id,
        bankLineIds: c.bankLineIds,
        bookEntryIds: c.bookEntryIds,
        status: 'pending_match',
        pendingChangeId: c.id,
      }))
    return [...pending, ...saved]
  }, [matches, pendingChanges, pendingUnmatchIds])

  const filterKey = `${filters.dateFrom}|${filters.dateTo}|${filters.direction}|${filters.amountQuery}`
  const linesPagination = usePagination(filteredLines.length, { resetKey: filterKey })
  const entriesPagination = usePagination(filteredEntries.length, { resetKey: filterKey })
  const matchedPagination = usePagination(combinedMatchedList.length)

  const visibleLines = filteredLines.slice(linesPagination.start, linesPagination.end)
  const visibleEntries = filteredEntries.slice(entriesPagination.start, entriesPagination.end)
  const visibleMatches = combinedMatchedList.slice(matchedPagination.start, matchedPagination.end)

  return (
    <section className="space-y-5">
      {/* Filters & Auto-match */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-medium text-slate-600">
            From Date
            <input
              type="date"
              value={filters.dateFrom}
              onChange={e => setFilters({ dateFrom: e.target.value })}
              className="mt-1 block rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            To Date
            <input
              type="date"
              value={filters.dateTo}
              onChange={e => setFilters({ dateTo: e.target.value })}
              className="mt-1 block rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
            />
          </label>
          {(filters.dateFrom || filters.dateTo) && (
            <button
              type="button"
              onClick={() => setFilters({ dateFrom: '', dateTo: '' })}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              All Dates
            </button>
          )}
          <label className="block text-xs font-medium text-slate-600">
            Direction
            <select
              value={filters.direction}
              onChange={e => setFilters({ direction: e.target.value })}
              className="mt-1 block rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
            >
              <option value="all">All</option>
              <option value="in">Money In</option>
              <option value="out">Money Out</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Amount Search
            <input
              type="text"
              placeholder="e.g. 1,250 or 1250"
              value={filters.amountQuery}
              onChange={e => setFilters({ amountQuery: e.target.value })}
              className="mt-1 block w-44 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={handleRunAutoMatch}
          disabled={unmatchedLines.length === 0 || unmatchedEntries.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Auto-Match
        </button>
      </div>

      {/* Manual Match Selection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-5 text-sm">
          <div>
            <span className="text-slate-500">Selected Bank ({manualStats.selLines.length}):</span>{' '}
            <strong className="text-slate-900">{formatINRFromPaise(manualStats.bankPaise)}</strong>
          </div>
          <div>
            <span className="text-slate-500">Selected Book ({manualStats.selEntries.length}):</span>{' '}
            <strong className="text-slate-900">{formatINRFromPaise(manualStats.bookPaise)}</strong>
          </div>
          <div>
            <span className="text-slate-500">Difference:</span>{' '}
            <strong
              className={
                manualStats.diffPaise === 0 ? 'text-emerald-700' : 'text-red-700'
              }
            >
              {formatINRFromPaise(manualStats.diffPaise)}
            </strong>
          </div>
          {manualStats.isManyToMany && (
            <span className="text-xs font-medium text-red-700">
              Many-to-many matches are not allowed
            </span>
          )}
          {(manualStats.selLines.length > 0 || manualStats.selEntries.length > 0) &&
            !manualStats.directionsAgree && (
              <span className="text-xs font-medium text-red-700">
                Directions must match
              </span>
            )}
        </div>

        <div className="flex items-center gap-2">
          {(manualStats.selLines.length > 0 || manualStats.selEntries.length > 0) && (
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={!manualStats.canMatch}
            onClick={() =>
              addPendingMatch({
                bankLineIds: selectedLineIds,
                bookEntryIds: selectedEntryIds,
                source: 'manual',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Link2 className="h-3.5 w-3.5" />
            Match Selected
          </button>
        </div>
      </div>

      {/* Unmatched Ledgers (Side-by-Side Accounting Tables) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-4 py-2.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Unmatched Bank Lines ({filteredLines.length})
            </h3>
            {filteredLines.length > 0 && (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Not Matched
              </span>
            )}
          </div>
          <div className="max-h-96 overflow-auto">
            {filteredLines.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                {bankLines.length === 0
                  ? 'No bank lines imported yet.'
                  : 'No unmatched bank lines match current filters.'}
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="w-8 px-3 py-2">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Particulars / Ref</th>
                    <th className="px-2 py-2 text-right">Dr (Out)</th>
                    <th className="px-3 py-2 text-right">Cr (In)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleLines.map(line => {
                    const checked = selectedLineIds.includes(line.id)
                    return (
                      <tr
                        key={line.id}
                        className={`hover:bg-slate-50 ${
                          checked ? 'bg-amber-50/70' : 'bg-white'
                        }`}
                      >
                        <td className="px-3 py-2 align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLineSelection(line.id)}
                            aria-label={`Select bank line ${line.id}`}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300"
                          />
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 align-top tabular-nums text-slate-700">
                          <div>{formatDisplayDate(line.date)}</div>
                          <div className="text-[11px] text-slate-400">{line.id}</div>
                        </td>
                        <td className="px-2 py-2 align-top">
                          <div className="font-medium text-slate-900">{line.narration}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            {line.ref && <span>Ref: {line.ref}</span>}
                            <span className="rounded bg-amber-100/80 px-1.5 py-0.2 text-[10px] font-medium text-amber-900">
                              Not Matched
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right align-top font-medium tabular-nums text-rose-700">
                          {line.direction === 'out' ? formatINR(line.amount) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right align-top font-medium tabular-nums text-emerald-700">
                          {line.direction === 'in' ? formatINR(line.amount) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          {linesPagination.total > 0 && (
            <Pagination
              className="px-4 py-2.5"
              {...linesPagination}
              onPageChange={linesPagination.setPage}
              onPageSizeChange={linesPagination.setPageSize}
            />
          )}
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-4 py-2.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Unmatched Book Entries ({filteredEntries.length})
            </h3>
            {filteredEntries.length > 0 && (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Not Matched
              </span>
            )}
          </div>
          <div className="max-h-96 overflow-auto">
            {filteredEntries.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No unmatched posted book entries match current filters.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="w-8 px-3 py-2">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="px-2 py-2">Date (IST)</th>
                    <th className="px-2 py-2">Particulars / Chq</th>
                    <th className="px-2 py-2 text-right">Debit (In)</th>
                    <th className="px-3 py-2 text-right">Credit (Out)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleEntries.map(entry => {
                    const checked = selectedEntryIds.includes(entry.id)
                    return (
                      <tr
                        key={entry.id}
                        className={`hover:bg-slate-50 ${
                          checked ? 'bg-amber-50/70' : 'bg-white'
                        }`}
                      >
                        <td className="px-3 py-2 align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEntrySelection(entry.id)}
                            aria-label={`Select book entry ${entry.id}`}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300"
                          />
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 align-top tabular-nums text-slate-700">
                          <div>{formatDisplayDate(toISTDate(entry.postedAt))}</div>
                          <div className="text-[11px] text-slate-400">{entry.id}</div>
                        </td>
                        <td className="px-2 py-2 align-top">
                          <div className="font-medium text-slate-900">{entry.narration}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            {entry.chequeNo && <span>Chq: {entry.chequeNo}</span>}
                            <span className="rounded bg-amber-100/80 px-1.5 py-0.2 text-[10px] font-medium text-amber-900">
                              Not Matched
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right align-top font-medium tabular-nums text-emerald-700">
                          {entry.type === 'debit' ? formatINR(entry.amount) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right align-top font-medium tabular-nums text-rose-700">
                          {entry.type === 'credit' ? formatINR(entry.amount) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          {entriesPagination.total > 0 && (
            <Pagination
              className="px-4 py-2.5"
              {...entriesPagination}
              onPageChange={entriesPagination.setPage}
              onPageSizeChange={entriesPagination.setPageSize}
            />
          )}
        </div>
      </div>

      {/* Matched List */}
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
        <div className="border-b border-slate-300 bg-slate-100 px-4 py-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Matched Transactions ({combinedMatchedList.length})
          </h3>
        </div>
        {combinedMatchedList.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">No matches yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleMatches.map(m => {
              const lines = m.bankLineIds.map(id => lineById.get(id)).filter(Boolean)
              const entries = m.bookEntryIds.map(id => entryById.get(id)).filter(Boolean)
              const total = lines.reduce((s, l) => s + (parseRupeesToPaise(l.amount) ?? 0), 0)

              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          m.status === 'saved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : m.status === 'pending_match'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {m.status === 'saved'
                          ? 'Saved'
                          : m.status === 'pending_match'
                            ? 'Pending Match'
                            : 'Pending Unmatch'}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatINRFromPaise(total)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Bank: {lines.map(l => `${l.id} (${l.narration})`).join(', ')} ↔ Book:{' '}
                      {entries.map(e => `${e.id} (${e.narration})`).join(', ')}
                    </div>
                  </div>

                  {m.status === 'saved' && (
                    <button
                      type="button"
                      onClick={() => addPendingUnmatch(m.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Unmatch
                    </button>
                  )}

                  {(m.status === 'pending_match' || m.status === 'pending_unmatch') && (
                    <button
                      type="button"
                      onClick={() => removePendingChange(m.pendingChangeId)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Undo
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <Pagination
          {...matchedPagination}
          onPageChange={matchedPagination.setPage}
          onPageSizeChange={matchedPagination.setPageSize}
        />
      </div>

      {proposals !== null && (
        <AutoMatchModal
          proposals={proposals}
          onAccept={handleAcceptProposal}
          onReject={handleRejectProposal}
          onAcceptAll={handleAcceptAllProposals}
          onClose={() => setProposals(null)}
        />
      )}
    </section>
  )
}
