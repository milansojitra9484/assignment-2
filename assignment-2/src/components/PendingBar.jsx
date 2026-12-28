import { AlertTriangle, CheckCircle2, RotateCcw, Save, Trash2, XCircle } from 'lucide-react'
import { useReconStore } from '../store/useReconStore.js'

export function PendingBar() {
  const pendingChanges = useReconStore(s => s.pendingChanges)
  const isSaving = useReconStore(s => s.isSaving)
  const saveError = useReconStore(s => s.saveError)
  const saveSuccess = useReconStore(s => s.saveSuccess)
  const conflictInfo = useReconStore(s => s.conflictInfo)
  const savePendingChanges = useReconStore(s => s.savePendingChanges)
  const discardPendingChanges = useReconStore(s => s.discardPendingChanges)
  const clearSaveFeedback = useReconStore(s => s.clearSaveFeedback)

  const hasFeedback = Boolean(saveError || saveSuccess || conflictInfo)
  if (pendingChanges.length === 0 && !hasFeedback) return null

  return (
    <div className="no-print space-y-2">
      {pendingChanges.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm">
          <div className="flex items-center gap-2 font-medium">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-600 px-2 text-xs font-semibold text-white">
              {pendingChanges.length}
            </span>
            <span>
              {pendingChanges.length === 1
                ? '1 pending change'
                : `${pendingChanges.length} pending changes`}{' '}
              not yet saved
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={discardPendingChanges}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Discard
            </button>
            <button
              type="button"
              onClick={savePendingChanges}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {conflictInfo && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">
                Save conflict (409): {conflictInfo.message}
              </p>
              <p className="mt-0.5 text-xs text-red-800">
                Conflicted IDs: {conflictInfo.conflictIds.join(', ')}.{' '}
                {conflictInfo.conflictedCount} conflicted change(s) were cleared and reloaded.{' '}
                {conflictInfo.keptCount > 0
                  ? `${conflictInfo.keptCount} other pending change(s) were kept so you can save again.`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearSaveFeedback}
            className="text-xs font-medium text-red-700 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>
              {saveError.status === 422 ? `Validation error (422): ` : 'Save failed: '}
              {saveError.message}
            </span>
          </div>
          {pendingChanges.length > 0 && saveError.status !== 422 && (
            <button
              type="button"
              onClick={savePendingChanges}
              disabled={isSaving}
              className="inline-flex items-center gap-1 rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Retry Save
            </button>
          )}
        </div>
      )}

      {saveSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              Saved changes ({saveSuccess.createdCount} matched, {saveSuccess.removedCount} unmatched)
              {saveSuccess.replayed ? ' — safely replayed' : ''}.
            </span>
          </div>
          <button
            type="button"
            onClick={clearSaveFeedback}
            className="text-xs font-medium text-emerald-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  )
}
