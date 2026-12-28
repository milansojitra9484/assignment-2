export const PAGE_SIZES = [10, 20, 25, 50, 100]

export function getVisiblePages(page, pageCount) {
  if (pageCount <= 5) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  const start = Math.min(Math.max(1, page - 2), pageCount - 4)
  return Array.from({ length: 5 }, (_, index) => start + index)
}