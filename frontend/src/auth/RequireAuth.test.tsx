import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({
  status: 'authenticated' as 'authenticated' | 'unauthenticated' | 'loading',
  user: { id: 'user-1', name: 'User One' } as { id: string; name: string } | null,
}))

vi.mock('./use-auth', () => ({
  useAuth: () => ({ status: state.status, user: state.user, refresh: vi.fn() }),
}))

import { GuestOnly } from './RequireAuth'

function renderRoute() {
  render(
    <MemoryRouter initialEntries={['/signin']}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/signin" element={<div>Sign in page</div>} />
        </Route>
        <Route path="/dashboard" element={<div>Dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('GuestOnly', () => {
  beforeEach(() => {
    state.status = 'authenticated'
    state.user = { id: 'user-1', name: 'User One' }
  })

  afterEach(cleanup)

  it('redirects signed-in visitors from /signin to /dashboard', () => {
    renderRoute()
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
  })

  it('shows /signin to guests', () => {
    state.status = 'unauthenticated'
    state.user = null
    renderRoute()
    expect(screen.getByText('Sign in page')).toBeInTheDocument()
  })
})
