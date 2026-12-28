import { useState } from 'react'
import { PAGE_SIZES } from '../utils/pagination.js'

export function usePagination(total, { pageSize = 25, resetKey } = {}) {
  const [state, setState] = useState({ page: 1, resetKey })
  const [size, setSize] = useState(pageSize)

  const pageCount = Math.max(1, Math.ceil(total / size))
  const rawPage = state.resetKey !== resetKey ? 1 : state.page
  const currentPage = Math.min(rawPage, pageCount)
  const start = (currentPage - 1) * size
  const end = Math.min(start + size, total)

  const setPage = next => {
    setState(prev => {
      const base = prev.resetKey !== resetKey ? 1 : prev.page
      const resolved = typeof next === 'function' ? next(base) : next
      return { page: resolved, resetKey }
    })
  }

  const changePageSize = next => {
    if (!PAGE_SIZES.includes(next)) return
    setSize(next)
    setState({ page: 1, resetKey })
  }

  return {
    page: currentPage,
    pageCount,
    pageSize: size,
    total,
    start,
    end,
    setPage,
    setPageSize: changePageSize,
  }
}
