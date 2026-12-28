# Bank Reconciliation Screen

A React 19 + Vite application for Indian business bank reconciliation (IST, `UTC+05:30`). Accountants can import bank CSV statements in `detailed`, `compact`, or `legacy` formats, auto-match or manually match bank lines against company book entries, safely persist pending changes under retries/concurrency conflicts, and generate a printable Bank Reconciliation Statement (BRS) with item-level drill-downs.

---

## Setup, Run, Lint & Test Commands

```bash
# Install dependencies
npm install

# Start development server (exposes window.mockControl)
npm run dev

# Run all unit and integration tests (Vitest + React Testing Library)
npm run test:run

# Run tests in watch mode
npm test

# Lint codebase
npm run lint

# Build production bundle
npm run build
```

---

## State-Management Decision & Folder Structure

### Folder Structure

```text
src/
  api/
    mockApi.js                  # Unmodified mock backend & mockControl test helpers
  utils/
    money.js                    # Decimal.js -> integer paise arithmetic, INR ₹ formatting, amount search
    dates.js                    # date-fns IST (UTC+05:30) conversions, DD/MM/YYYY formatting, CSV date parsers
    refs.js                     # Reference normalization (digits only, strip leading zeros) & narration helpers
    pagination.js               # Client-side table page window calculation
  hooks/
    usePagination.js            # Reusable pagination hook with filter reset support
  reconciliation.js             # 4 required pure functions: parseStatement, selectNewLines, autoMatch, reconcile
  store/
    useReconStore.js            # Server data, cursor pagination, pending changes, idempotency & 409 recovery
  components/
    Header.jsx                  # Account header and 3-step tab navigation
    ImportPanel.jsx             # CSV upload, format/balance summary, error blocking, deduplication & import
    ReconcileWorkspace.jsx      # Filters, manual match builder, paginated tables, matched list
    AutoMatchModal.jsx          # Auto-match proposal review (rule, day gap, Accept/Reject/Accept All)
    PendingBar.jsx              # Pending counter, Save/Discard, 409 conflict & 422/timeout alerts
    StatementView.jsx           # As-on BRS table (saved matches only), print styles, drill-down modals
    Pagination.jsx              # Accessible table pagination controls
  test/
    setup.js                    # Vitest + @testing-library/jest-dom setup
    primitives.test.js          # Money, IST dates, and reference/narration unit tests
    reconciliation.test.js      # Unit tests for all 4 pure functions + provided CSVs & mockApi checks
    pagination.test.jsx         # Pagination utility and component tests
    app.test.jsx                # Integration tests covering import, reconcile, save, conflicts, BRS
  App.jsx                       # Lazy-loaded 3-step shell, load/retry banner, beforeunload guard
  main.jsx                      # Entry point; exposes window.mockControl in DEV mode
```

---

## How Retries, Conflicts & Pending Changes Are Handled

1. **Pending Changes Queue:**
   - Accepted auto-match proposals, manual matches, and saved-match unmatches are queued locally in `pendingChanges` without mutating server records until **Save** is clicked.
   - `window.addEventListener('beforeunload', ...)` warns the user before closing or refreshing when `pendingChanges.length > 0`.
   - **Discard** drops all pending changes cleanly.

2. **Double-Click & Idempotent Retries (`importKey` / `requestId`):**
   - Both `importStatementLines` and `savePendingChanges` enforce a synchronous in-flight guard (`isImporting` / `isSaving`) before awaiting the API, preventing duplicate requests from rapid double clicks.
   - `ImportPanel` assigns one `importKey` per parsed file upload and reuses it on failure/retry, so `commit_then_timeout` replays cleanly without duplicating lines.
   - `savePendingChanges` generates a `requestId` for the current pending batch and preserves `activeSaveRequestId` across transient network, timeout (`commit_then_timeout`), and `5xx` failures. Any modification to `pendingChanges` invalidates `activeSaveRequestId` so modified batches receive a fresh ID.

3. **Optimistic Locking & `409` Conflict Recovery:**
   - Every `match` and `unmatch` payload attaches `expectedVersions` for all bank lines and book entries it touches, read from the latest known versions in the store.
   - On `409 CONFLICT`, the store reads `err.details.conflicts` (covering both record IDs and `matchId`s), separates conflicted pending changes from non-conflicted ones, reloads fresh records/matches from the API, surfaces the conflicted IDs to the user, and **retains all non-conflicted pending changes** ready for the next Save.
   - `422` validation errors are surfaced directly while preserving pending changes so the user can adjust or discard them.

---

## Assumptions, Known Limitations & Next Improvements

### Assumptions & Design Choices
- **Integer Paise Arithmetic:** All monetary parsing uses `decimal.js` into exact integer paise (`100 paise = ₹1`) to prevent IEEE-754 floating-point drift across large ledgers.
- **IST Timezone Safety:** Book entry `postedAt` timestamps are shifted explicitly by `+330` minutes (`UTC+05:30`) rather than relying on the browser's local timezone.
- **Connected-Component Clearance:** Multi-item matches (`1-to-many` / `many-to-1`) are evaluated as connected components in `reconcile(input)`; a match is cleared on `asOn` only when **every** bank line and book entry in that group is dated on or before `asOn`.

### Known Limitations & What I Would Improve Next
- **Client-side filtering/pagination:** Current data is paginated from `mockApi` (`limit: 50`) into memory and sliced client-side; with 10,000+ rows, server-side search/filter endpoints and virtualized scrolling would scale better.
- **Draft/Cancelled audit view:** Non-posted (`draft` / `cancelled`) book entries are excluded from matching and BRS per spec; adding a read-only filter tab for audit visibility could help accountants spot stale drafts.
- **Inline 1-to-many narration hints:** Adding fuzzy counterparty name similarity scoring on top of the strict `autoMatch` rules as an optional UI hint.

---

## AI Tools Disclosure

AI assistance (Antigravity) was used to:
- Audit edge cases in the provided CSV formats (`detailed`, `compact`, `legacy`) and `mockApi.js` (IST boundary timestamps, connected-component clearance, placeholder zero references, and `409` conflict handling).
- Scaffold and verify the pure reconciliation engine, Zustand store, UI components, and Vitest / React Testing Library test suites.
All generated code and test assertions were reviewed and verified against `ASSIGNMENT.md` and `npm run test:run`.
