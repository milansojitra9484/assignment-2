import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { mockControl } from '../api/mockApi'

afterEach(() => {
  cleanup()
  mockControl.reset()
})
