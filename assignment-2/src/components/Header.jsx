import { FileText, GitCompareArrows, Upload } from 'lucide-react'

const TABS = [
  { id: 'import', label: '1. Import Statement', icon: Upload },
  { id: 'reconcile', label: '2. Reconcile', icon: GitCompareArrows },
  { id: 'statement', label: '3. Reconciliation Statement', icon: FileText },
]

export function Header({ account, activeTab, onTabChange }) {
  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Bank Reconciliation</h1>
            <p className="text-xs text-slate-500">
              {account
                ? `${account.name} · ${account.accountNumber} · IST (UTC+05:30)`
                : 'Loading bank account...'}
            </p>
          </div>

          <nav aria-label="Reconciliation steps" className="flex flex-wrap gap-2">
            {TABS.map(tab => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>
      </div>
    </header>
  )
}