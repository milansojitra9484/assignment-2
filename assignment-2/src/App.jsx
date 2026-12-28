import { lazy, Suspense, useEffect, useState } from 'react'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { Header } from './components/Header.jsx'
import { PendingBar } from './components/PendingBar.jsx'
import { useReconStore } from './store/useReconStore.js'

const ImportPanel = lazy(() => import('./components/ImportPanel.jsx').then(module => ({ default: module.ImportPanel })))
const ReconcileWorkspace = lazy(() => import('./components/ReconcileWorkspace.jsx').then(module => ({ default: module.ReconcileWorkspace })))
const StatementView = lazy(() => import('./components/StatementView.jsx').then(module => ({ default: module.StatementView })))

function PanelFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center shadow-sm"
    >
      <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
      <p className="mt-3 text-sm text-slate-600">Loading...</p>
    </div>
  )
}

export function App() {
  const [activeTab, setActiveTab] = useState('import')

  const account = useReconStore(s => s.account)
  const loadState = useReconStore(s => s.loadState)
  const pendingChanges = useReconStore(s => s.pendingChanges)
  const loadAllData = useReconStore(s => s.loadAllData)

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  useEffect(() => {
    if (pendingChanges.length === 0) return undefined
    const handler = event => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [pendingChanges.length])

  const panel = {
    import: <ImportPanel onGoToReconcile={() => setActiveTab('reconcile')} />,
    reconcile: <ReconcileWorkspace />,
    statement: <StatementView />,
  }[activeTab]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header account={account} activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {loadState.loading && (
          <div
            role="status"
            className="no-print rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm"
          >
            {loadState.phase || 'Loading...'} (Book entries: {loadState.bookLoaded}, Bank lines:{' '}
            {loadState.bankLoaded})
          </div>
        )}

        {loadState.error && (
          <div
            role="alert"
            className="no-print flex items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{loadState.error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadAllData({ resume: true })}
              className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        <PendingBar />

        <Suspense fallback={<PanelFallback />}>{panel}</Suspense>
      </main>
    </div>
  )
}

export default App