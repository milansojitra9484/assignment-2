import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Pagination } from '../components/Pagination.jsx'
import { getVisiblePages } from '../utils/pagination.js'

describe('getVisiblePages', () => {
  it('returns all pages when few pages exist', () => {
    expect(getVisiblePages(3, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('caps the pager at five pages near the start', () => {
    expect(getVisiblePages(1, 20)).toEqual([1, 2, 3, 4, 5])
  })

  it('keeps a five-page window around the current page', () => {
    expect(getVisiblePages(10, 20)).toEqual([8, 9, 10, 11, 12])
  })

  it('keeps a five-page window at the end', () => {
    expect(getVisiblePages(20, 20)).toEqual([16, 17, 18, 19, 20])
  })

  it('never shows more than five page buttons', () => {
    for (let page = 1; page <= 100; page += 1) {
      const pages = getVisiblePages(page, 100).filter(value => typeof value === 'number')
      expect(pages).toHaveLength(5)
      expect(pages).toContain(page)
    }
  })
})

describe('Pagination', () => {
  it('hides pagination when there is only 1 page', () => {
    const { container } = render(
      <Pagination
        total={5}
        page={1}
        pageCount={1}
        pageSize={25}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )

    expect(container.firstChild).toBeNull()
  })

  it('shows the last partial page below its rows', () => {
    const { container } = render(
      <Pagination
        total={27}
        page={2}
        pageCount={3}
        pageSize={25}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )

    expect(container.querySelector('p[role="status"]').textContent).toBe('Showing 26–27 of 27')
    expect(screen.getByRole('button', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
  })

  it('reports page changes and page size changes', () => {
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()

    const { container } = render(
      <Pagination
        total={25}
        page={1}
        pageCount={3}
        pageSize={10}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    )

    expect(container.querySelector('p[role="status"]').textContent).toBe(
      'Showing 1–10 of 25',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onPageChange).toHaveBeenCalledWith(2)

    fireEvent.click(screen.getByRole('button', { name: 'Page 3' }))
    expect(onPageChange).toHaveBeenCalledWith(3)

    fireEvent.change(screen.getByLabelText(/Rows/), { target: { value: '25' } })
    expect(onPageSizeChange).toHaveBeenCalledWith(25)
  })
})