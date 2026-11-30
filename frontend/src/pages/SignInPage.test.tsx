import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  requestSignIn: vi.fn(),
  requestSignUp: vi.fn(),
}))

vi.mock('../lib/api', () => ({
  ApiError: class ApiError extends Error {
    status = 0
  },
  requestSignIn: state.requestSignIn,
  requestSignUp: state.requestSignUp,
}))

import { SignInPage } from './SignInPage'

describe('SignInPage submission guards', () => {
  beforeEach(() => {
    state.requestSignIn.mockReset().mockResolvedValue(undefined)
    state.requestSignUp.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('sends one request when the send button is clicked twice rapidly', async () => {
    render(<SignInPage />)
    fireEvent.change(screen.getByLabelText(/your email/i), {
      target: { value: 'double@example.com' },
    })

    const send = screen.getByRole('button', { name: /send me a sign-in link/i })
    fireEvent.click(send)
    fireEvent.click(send)

    await act(async () => {
      await Promise.resolve()
    })

    expect(state.requestSignIn).toHaveBeenCalledTimes(1)
    expect(state.requestSignIn).toHaveBeenCalledWith('double@example.com')
  })

  it('blocks resubmission during the cooldown after a successful send', async () => {
    vi.useFakeTimers()
    render(<SignInPage />)
    fireEvent.change(screen.getByLabelText(/your email/i), {
      target: { value: 'cooldown@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /send me a sign-in link/i }))

    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByText(/check your email/i)).toBeInTheDocument()
    const another = screen.getByRole('button', { name: /use another email/i })
    expect(another).toBeDisabled()
    expect(screen.getByText(/send another link in 60s/i)).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(another).toBeDisabled()
    fireEvent.click(another)
    expect(screen.queryByLabelText(/your email/i)).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(another).toBeEnabled()
    fireEvent.click(another)
    expect(screen.getByLabelText(/your email/i)).toBeInTheDocument()
    expect(state.requestSignIn).toHaveBeenCalledTimes(1)
  })
})
