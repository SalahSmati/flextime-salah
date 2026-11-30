import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Button, inputClass, Logo } from '../components/ui'
import { ApiError, requestSignIn, requestSignUp } from '../lib/api'

type Mode = 'signin' | 'signup'

const RESEND_COOLDOWN_SECONDS = 60

export function SignInPage() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const submitLock = useRef(false)
  const cooldownTimer = useRef<ReturnType<typeof window.setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (cooldownTimer.current !== null) {
        window.clearInterval(cooldownTimer.current)
      }
    }
  }, [])

  const startCooldown = () => {
    const deadline = Date.now() + RESEND_COOLDOWN_SECONDS * 1000
    setCooldown(RESEND_COOLDOWN_SECONDS)
    if (cooldownTimer.current !== null) {
      window.clearInterval(cooldownTimer.current)
    }
    cooldownTimer.current = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setCooldown(remaining)
      if (remaining === 0 && cooldownTimer.current !== null) {
        window.clearInterval(cooldownTimer.current)
        cooldownTimer.current = null
      }
    }, 1000)
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitLock.current || busy || cooldown > 0) return
    submitLock.current = true
    setBusy(true)
    setError(null)
    try {
      if (mode === 'signup') {
        await requestSignUp({ firstName, lastName, email })
      } else {
        await requestSignIn(email)
      }
      setSent(true)
      startCooldown()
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
      submitLock.current = false
    }
  }

  const showForm = () => {
    if (cooldown > 0) return
    setSent(false)
    setError(null)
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
              <Button
                variant="secondary"
                className="button--full"
                disabled={cooldown > 0}
                onClick={showForm}
              >
                Use another email
              </Button>
              {cooldown > 0 && (
                <p className="auth-card__hint" aria-live="polite">
                  You can send another link in {cooldown}s.
                </p>
              )}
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
                <Button type="submit" disabled={busy || cooldown > 0} className="button--full">
                  {busy ? 'Sending your link…' : 'Send me a sign-in link'}
                  {!busy && <Icon name="arrow" size={16} />}
                </Button>
              </form>
              <button
                className="text-button button--full"
                disabled={cooldown > 0}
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
