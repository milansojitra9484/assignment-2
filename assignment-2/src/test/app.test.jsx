import { beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, mockControl } from '../api/mockApi.js'
import App from '../App.jsx'
import { useReconStore } from '../store/useReconStore.js'

const VALID_CSV = [
  'Northwind Bank Ltd.',
  'Statement of Account',
  'Account No.,XXXXXX4821',
  'Account Name,KAVERI HOME SUPPLIES',
  'Period,01/04/2026 to 30/04/2026',
  '',
  'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '01/04/2026,IMPS/DR/309547/Metro Packaging,309547976322,"23,283.00",,"2,21,717.00"',
  '01/04/2026,NEFT CR-Joshi Furnishings,NWBN2026040148526,,"46,626.84","2,68,343.84"',
  '06/04/2026,CHQ PAID-451-Raj Steel,000000000451,"18,500.00",,"2,49,843.84"',
  '30/04/2026,NEFT  CR-Gupta Trading Co,NWBN2026043055410,,"15,000.00","2,64,843.84"',
  '',
  'STATEMENT SUMMARY',
  'Opening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal',
  '"2,45,000.00",2,2,"41,783.00","61,626.84","2,64,843.84"',
].join('\n')

const BROKEN_CSV = [
  'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '32/04/2026,Bad Date,1,100.00,,900.00',
  '02/04/2026,Both Sides,2,50.00,25.00,875.00',
  '',
  'STATEMENT SUMMARY',
  'Opening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal',
  '1000.00,1,0,100.00,0.00,950.00',
].join('\n')

function makeCsvFile(name, content) {
  const file = new File([content], name, { type: 'text/csv' })
  // Polyfill File.text() in jsdom if missing
  if (typeof file.text !== 'function') {
    file.text = async () => content
  }
  return file
}

describe('Bank Reconciliation App integration', () => {
  beforeEach(() => {
    cleanup()
    mockControl.reset()
    mockControl.setAllLatency(1)
    useReconStore.getState().resetStore()
  })

  it('paginates all 134 book entries and recovers via Retry when a page fails', async () => {
    const user = userEvent.setup()
    // Page 1 succeeds, page 2 fails with 500
    mockControl.failNext('listBookEntries', 200)
    // Reset failure queue cleanly and fail the 2nd call specifically:
    mockControl.reset()
    mockControl.setAllLatency(1)
    const origList = api.listBookEntries
    let callNum = 0
    api.listBookEntries = async args => {
      callNum += 1
      if (callNum === 2) {
        mockControl.failNext('listBookEntries', 500)
      }
      return origList(args)
    }

    try {
      render(<App />)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(/500/)

      await user.click(screen.getByRole('button', { name: /Retry/i }))

      await waitFor(() => {
        expect(useReconStore.getState().loadState.initialized).toBe(true)
      })
      expect(useReconStore.getState().bookEntries).toHaveLength(134)
    } finally {
      api.listBookEntries = origList
    }
  })

  it('blocks import on faulty or unbalanced CSV and imports valid CSV with deduplication & timeout retry', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    const uploadInput = await screen.findByLabelText(/Upload bank statement CSV/i)

    // Faulty CSV blocks import and shows all row errors
    await user.upload(uploadInput, makeCsvFile('broken.csv', BROKEN_CSV))
    expect(await screen.findByText(/Row 2:/)).toBeInTheDocument()
    expect(screen.getByText(/Row 3:/)).toBeInTheDocument()
    expect(screen.getByText(/Import Blocked/i)).toBeInTheDocument()
    expect(mockControl.getCallCount('importBankLines')).toBe(0)

    // Valid CSV with commit_then_timeout -> Retry replays safely with zero duplicates
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))
    const importBtn = await screen.findByRole('button', { name: /Import 4 New Lines/i })

    mockControl.failNext('importBankLines', 'commit_then_timeout')
    await user.click(importBtn)

    expect(await screen.findByText(/Import failed: Request timed out/i)).toBeInTheDocument()
    expect(mockControl.getBankLines()).toHaveLength(4)

    await user.click(screen.getByRole('button', { name: /Retry Import/i }))
    expect(await screen.findByText(/replayed safely/i)).toBeInTheDocument()
    expect(mockControl.getBankLines()).toHaveLength(4)

    // Re-uploading exact same file reports 0 new lines
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))
    expect(await screen.findByText(/No new lines to import/i)).toBeInTheDocument()
  })

  it('prevents double-click duplicate imports when importBankLines is slow', async () => {
    const user = userEvent.setup()
    mockControl.setLatency('importBankLines', 40)
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    const uploadInput = await screen.findByLabelText(/Upload bank statement CSV/i)
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))

    const importBtn = await screen.findByRole('button', { name: /Import 4 New Lines/i })
    await user.dblClick(importBtn)

    expect(await screen.findByText(/Imported/i)).toBeInTheDocument()
    expect(mockControl.getCallCount('importBankLines')).toBe(1)
    expect(mockControl.getBankLines()).toHaveLength(4)
  })

  it('supports filters (1,250 & 1250), auto-match review, and manual 1-to-many matching rules', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    // Import 4 lines first
    const uploadInput = await screen.findByLabelText(/Upload bank statement CSV/i)
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))
    await user.click(await screen.findByRole('button', { name: /Import 4 New Lines/i }))
    await screen.findByText(/Imported/i)

    await user.click(screen.getByRole('button', { name: /2\. Reconcile/i }))

    // Cancelled BE-0021 and draft BE-0129 must never appear
    expect(screen.queryByText(/BE-0021/)).not.toBeInTheDocument()
    expect(screen.queryByText(/BE-0129/)).not.toBeInTheDocument()

    // Amount search finds 18500.00 using both "18,500" and "18500"
    const searchInput = await screen.findByLabelText(/Amount Search/i)
    await user.type(searchInput, '18,500')
    expect(screen.getByText(/CHQ PAID-451-Raj Steel/i)).toBeInTheDocument()
    expect(screen.queryByText(/Metro Packaging/i)).not.toBeInTheDocument()

    await user.clear(searchInput)
    await user.type(searchInput, '18500')
    expect(screen.getByText(/CHQ PAID-451-Raj Steel/i)).toBeInTheDocument()
    await user.clear(searchInput)

    // Auto-match review: reject 1, accept 1, accept remaining
    await user.click(screen.getByRole('button', { name: /Auto-Match/i }))
    const dialog = await screen.findByRole('dialog', { name: /Auto-match proposals/i })
    expect(within(dialog).getAllByRole('button', { name: /Accept proposal/i })).toHaveLength(3)

    // Reject first proposal, accept next, then Accept All remaining (1)
    await user.click(within(dialog).getByRole('button', { name: /Reject proposal BL-00001/i }))
    await user.click(within(dialog).getByRole('button', { name: /Accept proposal BL-00002/i }))
    await user.click(within(dialog).getByRole('button', { name: /Accept All/i }))

    expect(screen.getByText(/2 pending changes not yet saved/i)).toBeInTheDocument()
    expect(mockControl.getMatches()).toHaveLength(0)

    // Manual match rules: clear date filter so BE-0048 (May 1 IST) is visible, and show 100 rows
    await user.click(screen.getByRole('button', { name: /All Dates/i }))
    const rowsSelects = screen.getAllByLabelText(/Rows/i)
    await user.selectOptions(rowsSelects[0], '100')

    // Mismatched amount / opposing direction / many-to-many block checks
    const matchBtn = screen.getByRole('button', { name: /Match Selected/i })
    expect(matchBtn).toBeDisabled()

    await user.click(screen.getByLabelText('Select bank line BL-00004'))
    // Select BE-0045 (5000), BE-0047 (6000), BE-0048 (4000) = 15,000
    await user.click(screen.getByLabelText('Select book entry BE-0045'))
    expect(matchBtn).toBeDisabled()
    await user.click(screen.getByLabelText('Select book entry BE-0047'))
    await user.click(screen.getByLabelText('Select book entry BE-0048'))
    expect(matchBtn).toBeEnabled()

    await user.click(matchBtn)
    expect(screen.getByText(/3 pending changes not yet saved/i)).toBeInTheDocument()
  })

  it('handles save timeout replay, 409 partial conflict recovery, 422 errors, and beforeunload', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    const uploadInput = await screen.findByLabelText(/Upload bank statement CSV/i)
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))
    await user.click(await screen.findByRole('button', { name: /Import 4 New Lines/i }))
    await screen.findByText(/Imported/i)

    await user.click(screen.getByRole('button', { name: /2\. Reconcile/i }))

    // Queue 2 matches via Auto-Match (BL-00001<->BE-0002, BL-00002<->BE-0001)
    await user.click(screen.getByRole('button', { name: /Auto-Match/i }))
    const dialog = await screen.findByRole('dialog', { name: /Auto-match proposals/i })
    await user.click(within(dialog).getByRole('button', { name: /Accept proposal BL-00001/i }))
    await user.click(within(dialog).getByRole('button', { name: /Accept proposal BL-00002/i }))
    await user.click(within(dialog).getByRole('button', { name: /Close/i }))

    // beforeunload warns while pending changes exist
    const unloadEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(true)

    // Another user matches BL-00001 with BE-0002 -> 409 on change 1, keeps change 2!
    mockControl.otherUserMatch({ bankLineIds: ['BL-00001'], bookEntryIds: ['BE-0002'] })

    await user.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(/Save conflict \(409\)/i)).toBeInTheDocument()
    expect(screen.getByText(/1 pending change not yet saved/i)).toBeInTheDocument()

    // Test 422 display clearly, then commit_then_timeout replay on remaining change
    mockControl.failNext('saveMatches', 422)
    await user.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(/Validation error \(422\)/i)).toBeInTheDocument()

    mockControl.failNext('saveMatches', 'commit_then_timeout')
    await user.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(/Save failed: Request timed out/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Retry Save/i }))
    expect(await screen.findByText(/safely replayed/i)).toBeInTheDocument()
    expect(mockControl.getMatches()).toHaveLength(2)

    // No pending changes -> beforeunload does not block
    const cleanUnload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(cleanUnload)
    expect(cleanUnload.defaultPrevented).toBe(false)
  })

  it('handles cancelBookEntry 409 conflict and renders BRS statement with drill-downs excluding pending changes', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    const uploadInput = await screen.findByLabelText(/Upload bank statement CSV/i)
    await user.upload(uploadInput, makeCsvFile('april.csv', VALID_CSV))
    await user.click(await screen.findByRole('button', { name: /Import 4 New Lines/i }))
    await screen.findByText(/Imported/i)

    await user.click(screen.getByRole('button', { name: /2\. Reconcile/i }))
    await user.click(screen.getByRole('button', { name: /Auto-Match/i }))
    const dialog = await screen.findByRole('dialog', { name: /Auto-match proposals/i })
    await user.click(within(dialog).getByRole('button', { name: /Accept All/i }))

    // Cancel BE-0003 before saving -> 409 conflict drops BL-00003<->BE-0003 and keeps the other 2
    mockControl.cancelBookEntry('BE-0003')
    await user.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(/Save conflict \(409\)/i)).toBeInTheDocument()
    expect(screen.getByText(/2 pending changes not yet saved/i)).toBeInTheDocument()

    // Save the remaining 2 matches, then add a pending unmatch before checking BRS
    await user.click(screen.getByRole('button', { name: /^Save$/i }))
    await screen.findByText(/Saved changes/i)

    await user.click(screen.getAllByRole('button', { name: /Unmatch/i })[0])

    await user.click(screen.getByRole('button', { name: /3\. Reconciliation Statement/i }))

    // Pending changes are excluded with warning
    expect(await screen.findByText(/Pending changes \(1\) are not included in this statement/i)).toBeInTheDocument()

    // Bank closing balance pre-filled from April statement
    expect(screen.getByLabelText(/Bank Closing Balance/i)).toHaveValue('264843.84')

    // Click an outstanding drill-down bucket and verify modal opens
    const depositsBtn = screen.getByRole('button', { name: /Deposits \/ Receipts Not Credited/i })
    await user.click(depositsBtn)
    expect(await screen.findByRole('dialog', { name: /Deposits, Not Credited/i })).toBeInTheDocument()
  })

  it('shows default mockApi BRS data immediately and shows No Data with empty values when selected date has no data', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(useReconStore.getState().loadState.initialized).toBe(true))

    await user.click(screen.getByRole('button', { name: /3\. Reconciliation Statement/i }))

    // Default mockApi account + book entries render immediately as on 30/04/2026
    expect(await screen.findByText('Balance as per Company Books')).toBeInTheDocument()
    expect(screen.getByText(/30\/04\/2026/)).toBeInTheDocument()
    expect(screen.queryByText('No Data')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Print Statement/i })).toBeEnabled()

    // Date filter updates BRS figures for another valid date (e.g. 15/05/2026)
    const dateInput = screen.getByLabelText(/As On Date/i)
    await user.clear(dateInput)
    await user.type(dateInput, '2026-05-15')
    expect(screen.getByText(/15\/05\/2026/)).toBeInTheDocument()
    expect(screen.queryByText('No Data')).not.toBeInTheDocument()

    // Selecting a date after available book records (e.g. 2026-08-15) or future date (20/01/2027) displays "No Data" and "—"
    await user.clear(dateInput)
    await user.type(dateInput, '2026-08-15')
    expect(screen.getByText(/available book records cover 01\/04\/2026 – 01\/07\/2026/i)).toBeInTheDocument()
    expect(screen.getByText('No Data')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Print Statement/i })).toBeDisabled()

    await user.clear(dateInput)
    await user.type(dateInput, '2027-01-20')
    expect(screen.getByText(/No data available for future date 20\/01\/2027/i)).toBeInTheDocument()
    expect(screen.getByText('No Data')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Print Statement/i })).toBeDisabled()

    // Clicking Print Statement on valid date opens bank-style PDF preview modal
    await user.clear(dateInput)
    await user.type(dateInput, '2026-04-30')
    await user.click(screen.getByRole('button', { name: /Print Statement/i }))
    expect(
      await screen.findByRole('dialog', { name: /Bank Reconciliation Statement PDF Preview/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Save as PDF \/ Print/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Close PDF preview/i }))

    // Non-numeric balance displays validation alert and "No Data"
    const balanceInput = screen.getByLabelText(/Bank Closing Balance/i)
    await user.type(balanceInput, 'abc')
    expect(screen.getByText(/Enter a valid numeric bank closing balance/i)).toBeInTheDocument()
    expect(screen.getByText('No Data')).toBeInTheDocument()
  })
})
