import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({
  verifySignInToken: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock('../lib/api', () => ({
  verifySignInToken: state.verifySignInToken,
}))

vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({ refresh: state.refresh }),
}))

import { VerifyLinkPage } from './VerifyLinkPage'

function renderVerify(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/auth/verify${search}`]}>
      <Routes>
        <Route path="/auth/verify" element={<VerifyLinkPage />} />
        <Route path="/dashboard" element={<div>Dashboard page</div>} />
        <Route path="/signin" element={<div>Sign in page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('VerifyLinkPage token validation', () => {
  beforeEach(() => {
    state.verifySignInToken.mockReset().mockResolvedValue(undefined)
    state.refresh.mockReset().mockResolvedValue(undefined)
  })

  afterEach(cleanup)

  it.each(['', '?token=', '?token=%20%20%20'])(
    'shows an invalid-link message for a missing or blank token (%s)',
    async (search) => {
      renderVerify(search)

      expect(await screen.findByText(/missing its sign-in token/i)).toBeInTheDocument()
      expect(screen.queryByRole('status', { name: /verifying sign-in link/i })).not.toBeInTheDocument()
      expect(state.verifySignInToken).not.toHaveBeenCalled()
      expect(state.refresh).not.toHaveBeenCalled()
    },
  )

  it('lets a visitor request a new link when the token is missing', async () => {
    renderVerify()

    fireEvent.click(await screen.findByRole('button', { name: /request a new link/i }))
    expect(screen.getByText('Sign in page')).toBeInTheDocument()
  })

  it('verifies, refreshes and redirects when the token is present', async () => {
    renderVerify('?token=valid-token')

    await waitFor(() => expect(screen.getByText('Dashboard page')).toBeInTheDocument())
    expect(state.verifySignInToken).toHaveBeenCalledWith('valid-token')
    expect(state.refresh).toHaveBeenCalledTimes(1)
  })

  it('shows the expired-link message when verification fails', async () => {
    state.verifySignInToken.mockRejectedValue(new Error('Invalid or expired token.'))

    renderVerify('?token=bad-token')

    expect(await screen.findByText(/expired or has already been used/i)).toBeInTheDocument()
    expect(state.refresh).not.toHaveBeenCalled()
  })
})
