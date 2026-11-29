import { useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Button, inputClass, Logo } from '../components/ui'
import { ApiError, requestSignIn, requestSignUp } from '../lib/api'

type Mode = 'signin' | 'signup'

export function SignInPage() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (mode === 'signup') {
        await requestSignUp({ firstName, lastName, email })
      } else {
        await requestSignIn(email)
      }
      setSent(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError('No account found for that email. Create an account first.')
      } else if (err instanceof ApiError && err.message) {
        setError(err.message)
      } else {
        setError("We couldn't send a sign-in link. Please try again.")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <div className="auth-card__panel">
          {sent ? (
            <>
              <div className="auth-card__icon">
                <Icon name="link" size={25} />
              </div>
              <h1 className="auth-card__title">Check your email</h1>
              <p className="auth-card__copy">
                We sent a sign-in link to {email}.
              </p>
              <Button variant="secondary" className="button--full" onClick={() => setSent(false)}>
                Use another email
              </Button>
            </>
          ) : (
            <>
              <h1 className="auth-card__title auth-card__title--large">
                {mode === 'signup' ? 'Create an account' : 'Sign in'}
              </h1>
              <p className="auth-card__copy">We’ll email you a sign-in link.</p>
              <form onSubmit={(event) => void onSubmit(event)} className="form-stack">
                <label className="field">
                  <span className="field__label">Your email</span>
                  <input
                    type="email"
                    required
                    name="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={inputClass}
                  />
                </label>
                {mode === 'signup' && (
                  <div className="field-row">
                    <label className="field">
                      <span className="field__label">First name</span>
                      <input
                        required
                        name="first"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(event) => setFirstName(event.target.value)}
                        className={inputClass}
                      />
                    </label>
                    <label className="field">
                      <span className="field__label">Last name</span>
                      <input
                        required
                        name="last"
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(event) => setLastName(event.target.value)}
                        className={inputClass}
                      />
                    </label>
                  </div>
                )}
                {error && (
                  <p role="alert" className="field__error">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="button--full">
                  {busy ? 'Sending your link…' : 'Send me a sign-in link'}
                  {!busy && <Icon name="arrow" size={16} />}
                </Button>
              </form>
              <button
                className="text-button button--full"
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup')
                  setError(null)
                }}
              >
                {mode === 'signup'
                  ? 'Already have an account? Sign in'
                  : 'New here? Create an account'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
