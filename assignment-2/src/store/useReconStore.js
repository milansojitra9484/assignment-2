import { create } from 'zustand'
import { api, ApiError } from '../api/mockApi.js'

function makeId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function emptyLoadState() {
  return {
    loading: false,
    initialized: false,
    phase: '',
    bookLoaded: 0,
    bankLoaded: 0,
    error: null,
    bookCursor: null,
    bankCursor: null,
    bookDone: false,
    bankDone: false,
    accountDone: false,
    matchesDone: false,
  }
}

function mergeById(existing, incoming) {
  const map = new Map(existing.map(item => [item.id, item]))
  for (const item of incoming) {
    map.set(item.id, item)
  }
  return [...map.values()]
}

function getTouchedIds(change, matchesById) {
  if (change.type === 'match') {
    return [...change.bankLineIds, ...change.bookEntryIds]
  }
  const match = matchesById.get(change.matchId)
  if (!match) return [change.matchId]
  return [...match.bankLineIds, ...match.bookEntryIds]
}

function buildExpectedVersions(change, lineMap, entryMap, matchesById) {
  const expectedVersions = {}
  const bankIds =
    change.type === 'match'
      ? change.bankLineIds
      : matchesById.get(change.matchId)?.bankLineIds || []
  const bookIds =
    change.type === 'match'
      ? change.bookEntryIds
      : matchesById.get(change.matchId)?.bookEntryIds || []

  for (const id of bankIds) {
    const line = lineMap.get(id)
    if (line) expectedVersions[id] = line.version
  }
  for (const id of bookIds) {
    const entry = entryMap.get(id)
    if (entry) expectedVersions[id] = entry.version
  }
  return expectedVersions
}

export const useReconStore = create((set, get) => ({
  // Server data
  account: null,
  bookEntries: [],
  bankLines: [],
  matches: [],

  // Loading & cursor pagination
  loadState: emptyLoadState(),

  // Session import metadata & defaults
  latestImportPeriod: null,
  latestImportClosingBalance: '',

  // Import mutation state
  isImporting: false,
  importError: null,
  importSuccess: null,

  // Reconcile UI state
  filters: {
    dateFrom: '',
    dateTo: '',
    direction: 'all',
    amountQuery: '',
  },
  selectedLineIds: [],
  selectedEntryIds: [],

  // Pending changes & save mutation state
  pendingChanges: [],
  isSaving: false,
  activeSaveRequestId: null,
  saveError: null,
  saveSuccess: null,
  conflictInfo: null,

  // BRS statement inputs
  brsAsOn: '',
  brsBankBalance: '',
  brsBalanceAutoFilled: false,

  resetStore: () =>
    set({
      account: null,
      bookEntries: [],
      bankLines: [],
      matches: [],
      loadState: emptyLoadState(),
      latestImportPeriod: null,
      latestImportClosingBalance: '',
      isImporting: false,
      importError: null,
      importSuccess: null,
      filters: { dateFrom: '', dateTo: '', direction: 'all', amountQuery: '' },
      selectedLineIds: [],
      selectedEntryIds: [],
      pendingChanges: [],
      isSaving: false,
      activeSaveRequestId: null,
      saveError: null,
      saveSuccess: null,
      conflictInfo: null,
      brsAsOn: '',
      brsBankBalance: '',
      brsBalanceAutoFilled: false,
    }),

  loadAllData: async ({ resume = false } = {}) => {
    const current = get().loadState
    if (current.loading) return

    set({
      loadState: {
        ...(resume ? current : emptyLoadState()),
        loading: true,
        error: null,
        phase: 'Loading account details...',
      },
    })

    try {
      if (!get().loadState.accountDone) {
        const account = await api.getBankAccount()
        set(s => ({
          account,
          loadState: { ...s.loadState, accountDone: true },
        }))
      }

      if (!get().loadState.bookDone) {
        set(s => ({ loadState: { ...s.loadState, phase: 'Loading book entries...' } }))
        let cursor = get().loadState.bookCursor
        let entriesAcc = resume ? get().bookEntries : []
        if (!resume) set({ bookEntries: [] })

        while (true) {
          const page = await api.listBookEntries({ cursor, limit: 50 })
          entriesAcc = mergeById(entriesAcc, page.entries)
          cursor = page.nextCursor
          set(s => ({
            bookEntries: entriesAcc,
            loadState: {
              ...s.loadState,
              bookLoaded: entriesAcc.length,
              bookCursor: cursor,
              bookDone: cursor === null,
            },
          }))
          if (cursor === null) break
        }
      }

      if (!get().loadState.bankDone) {
        set(s => ({ loadState: { ...s.loadState, phase: 'Loading bank lines...' } }))
        let cursor = get().loadState.bankCursor
        let linesAcc = resume ? get().bankLines : []
        if (!resume) set({ bankLines: [] })

        while (true) {
          const page = await api.listBankLines({ cursor, limit: 50 })
          linesAcc = mergeById(linesAcc, page.lines)
          cursor = page.nextCursor
          set(s => ({
            bankLines: linesAcc,
            loadState: {
              ...s.loadState,
              bankLoaded: linesAcc.length,
              bankCursor: cursor,
              bankDone: cursor === null,
            },
          }))
          if (cursor === null) break
        }
      }

      if (!get().loadState.matchesDone) {
        set(s => ({ loadState: { ...s.loadState, phase: 'Loading saved matches...' } }))
        const matches = await api.listMatches()
        set(s => ({
          matches,
          loadState: { ...s.loadState, matchesDone: true },
        }))
      }

      set(s => ({
        loadState: {
          ...s.loadState,
          loading: false,
          initialized: true,
          phase: '',
          error: null,
        },
      }))
    } catch (err) {
      set(s => ({
        loadState: {
          ...s.loadState,
          loading: false,
          error: err?.message || 'Failed to load reconciliation data',
        },
      }))
    }
  },

  refreshBankLines: async () => {
    const lines = []
    let cursor = null
    do {
      const page = await api.listBankLines({ cursor, limit: 50 })
      lines.push(...page.lines)
      cursor = page.nextCursor
    } while (cursor !== null)
    set(s => ({
      bankLines: lines,
      loadState: { ...s.loadState, bankLoaded: lines.length, bankDone: true, bankCursor: null },
    }))
    return lines
  },

  importStatementLines: async ({ importKey, fileName, lines, period, closingBalance }) => {
    if (get().isImporting) return null
    set({ isImporting: true, importError: null, importSuccess: null })

    try {
      const result = await api.importBankLines({ importKey, fileName, lines })
      await get().refreshBankLines()
      set(s => ({
        isImporting: false,
        importError: null,
        importSuccess: {
          fileName,
          importedCount: result.lineIds.length,
          replayed: Boolean(result.replayed),
        },
        latestImportPeriod: period,
        latestImportClosingBalance: closingBalance,
        filters: {
          ...s.filters,
          dateFrom: period?.from || s.filters.dateFrom,
          dateTo: period?.to || s.filters.dateTo,
        },
        brsAsOn: period?.to || s.brsAsOn,
        brsBankBalance: closingBalance || s.brsBankBalance,
        brsBalanceAutoFilled: Boolean(closingBalance),
      }))
      return result
    } catch (err) {
      set({
        isImporting: false,
        importError: err?.message || 'Failed to import bank statement',
      })
      return null
    }
  },

  clearImportFeedback: () => set({ importError: null, importSuccess: null }),

  setFilters: patch =>
    set(s => ({
      filters: { ...s.filters, ...patch },
    })),

  toggleLineSelection: id =>
    set(s => ({
      selectedLineIds: s.selectedLineIds.includes(id)
        ? s.selectedLineIds.filter(x => x !== id)
        : [...s.selectedLineIds, id],
    })),

  toggleEntrySelection: id =>
    set(s => ({
      selectedEntryIds: s.selectedEntryIds.includes(id)
        ? s.selectedEntryIds.filter(x => x !== id)
        : [...s.selectedEntryIds, id],
    })),

  clearSelection: () => set({ selectedLineIds: [], selectedEntryIds: [] }),

  addPendingMatch: ({ bankLineIds, bookEntryIds, source = 'manual' }) =>
    set(s => ({
      pendingChanges: [
        ...s.pendingChanges,
        { id: makeId('chg'), type: 'match', bankLineIds, bookEntryIds, source },
      ],
      selectedLineIds: [],
      selectedEntryIds: [],
      activeSaveRequestId: null,
      saveError: null,
      saveSuccess: null,
    })),

  addPendingMatches: list =>
    set(s => ({
      pendingChanges: [
        ...s.pendingChanges,
        ...list.map(item => ({
          id: makeId('chg'),
          type: 'match',
          bankLineIds: item.bankLineIds,
          bookEntryIds: item.bookEntryIds,
          source: item.source || 'auto',
        })),
      ],
      activeSaveRequestId: null,
      saveError: null,
      saveSuccess: null,
    })),

  addPendingUnmatch: matchId =>
    set(s => {
      if (s.pendingChanges.some(c => c.type === 'unmatch' && c.matchId === matchId)) {
        return s
      }
      return {
        pendingChanges: [
          ...s.pendingChanges,
          { id: makeId('chg'), type: 'unmatch', matchId },
        ],
        activeSaveRequestId: null,
        saveError: null,
        saveSuccess: null,
      }
    }),

  removePendingChange: changeId =>
    set(s => ({
      pendingChanges: s.pendingChanges.filter(c => c.id !== changeId),
      activeSaveRequestId: null,
      saveError: null,
    })),

  discardPendingChanges: () =>
    set({
      pendingChanges: [],
      activeSaveRequestId: null,
      saveError: null,
      conflictInfo: null,
      saveSuccess: null,
    }),

  savePendingChanges: async () => {
    const state = get()
    if (state.isSaving || state.pendingChanges.length === 0) return null

    const requestId = state.activeSaveRequestId || makeId('save')
    set({
      isSaving: true,
      activeSaveRequestId: requestId,
      saveError: null,
      saveSuccess: null,
      conflictInfo: null,
    })

    const lineMap = new Map(state.bankLines.map(l => [l.id, l]))
    const entryMap = new Map(state.bookEntries.map(e => [e.id, e]))
    const matchesById = new Map(state.matches.map(m => [m.id, m]))

    const payloadChanges = state.pendingChanges.map(change => {
      const expectedVersions = buildExpectedVersions(change, lineMap, entryMap, matchesById)
      if (change.type === 'match') {
        return {
          type: 'match',
          bankLineIds: change.bankLineIds,
          bookEntryIds: change.bookEntryIds,
          expectedVersions,
        }
      }
      return {
        type: 'unmatch',
        matchId: change.matchId,
        expectedVersions,
      }
    })

    try {
      const result = await api.saveMatches({ requestId, changes: payloadChanges })

      const updatedLines = new Map((result.records?.bankLines || []).map(r => [r.id, r]))
      const updatedEntries = new Map((result.records?.bookEntries || []).map(r => [r.id, r]))
      const removedSet = new Set(result.removedMatchIds || [])

      set(s => ({
        bankLines: s.bankLines.map(line =>
          updatedLines.has(line.id) ? { ...line, ...updatedLines.get(line.id) } : line,
        ),
        bookEntries: s.bookEntries.map(entry =>
          updatedEntries.has(entry.id) ? { ...entry, ...updatedEntries.get(entry.id) } : entry,
        ),
        matches: [
          ...s.matches.filter(m => !removedSet.has(m.id)),
          ...(result.created || []),
        ],
        pendingChanges: [],
        isSaving: false,
        activeSaveRequestId: null,
        saveError: null,
        conflictInfo: null,
        saveSuccess: {
          createdCount: (result.created || []).length,
          removedCount: (result.removedMatchIds || []).length,
          replayed: Boolean(result.replayed),
        },
      }))
      return result
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const conflictIds = new Set(err.details?.conflicts || [])
        const currentMatchesById = new Map(get().matches.map(m => [m.id, m]))
        const conflicted = []
        const remaining = []

        for (const change of get().pendingChanges) {
          const touched = getTouchedIds(change, currentMatchesById)
          const isConflicted =
            (change.type === 'unmatch' && conflictIds.has(change.matchId)) ||
            touched.some(id => conflictIds.has(id))
          if (isConflicted) conflicted.push(change)
          else remaining.push(change)
        }

        // Reload server records & matches so remaining pending changes get fresh versions.
        try {
          await get().loadAllData({ resume: false })
        } catch {
          // Even if reload fails, keep remaining pending changes safely.
        }

        set({
          pendingChanges: remaining,
          isSaving: false,
          activeSaveRequestId: null,
          saveError: null,
          conflictInfo: {
            message: err.message,
            conflictIds: [...conflictIds],
            conflictedCount: conflicted.length,
            keptCount: remaining.length,
          },
        })
        return null
      }

      // On 422, network, timeout, or 5xx: keep pendingChanges;
      // keep activeSaveRequestId for transient/timeout errors so retry is idempotent.
      const isValidation = err instanceof ApiError && err.status === 422
      set({
        isSaving: false,
        activeSaveRequestId: isValidation ? null : requestId,
        saveError: {
          status: err?.status ?? 0,
          code: err?.code || 'ERROR',
          message: err?.message || 'Save failed',
        },
      })
      return null
    }
  },

  setBrsAsOn: brsAsOn =>
    set(s => {
      const matchesLatestEnd = Boolean(
        s.latestImportPeriod?.to && brsAsOn === s.latestImportPeriod.to,
      )
      if (matchesLatestEnd && s.latestImportClosingBalance && (!s.brsBankBalance || s.brsBalanceAutoFilled)) {
        return {
          brsAsOn,
          brsBankBalance: s.latestImportClosingBalance,
          brsBalanceAutoFilled: true,
        }
      }
      if (!matchesLatestEnd && s.brsBalanceAutoFilled) {
        return {
          brsAsOn,
          brsBankBalance: '',
          brsBalanceAutoFilled: false,
        }
      }
      return { brsAsOn }
    }),
  setBrsBankBalance: brsBankBalance =>
    set({ brsBankBalance, brsBalanceAutoFilled: false }),
  clearSaveFeedback: () => set({ saveSuccess: null, saveError: null, conflictInfo: null }),
}))
