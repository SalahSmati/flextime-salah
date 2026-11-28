import { useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Button, inputClass, Logo } from '../components/ui'
import { requestSignIn, requestSignUp } from '../lib/api'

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
    } catch {
      setError('We couldn’t send a sign-in link. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Logo />
        <div className="mt-10 rounded-xl border border-[#e0e3d7] bg-white p-8">
          {sent ? (
            <>
              <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#eff2e5]">
                <Icon name="link" size={25} />
              </div>
              <h1 className="text-2xl font-semibold">Check your email</h1>
              <p className="mb-6 mt-3 text-sm leading-relaxed text-[#73786b]">
                We sent a sign-in link to {email}. Open it to find your people.
              </p>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => setSent(false)}
              >
                Use another email
              </Button>
            </>
          ) : (
            <>
              
              <h1 className="mb-3 mt-3 text-3xl font-semibold tracking-tight">
                {mode === 'signup' ? 'Find time for your people.' : 'Good to see you again.'}
              </h1>
              <p className="mb-7 text-sm text-[#73786b]">
                No passwords. Just a little link in your inbox.
              </p>
              <form onSubmit={(event) => void onSubmit(event)} className="space-y-4">
                  <label className="block text-sm">
                  Your email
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
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-sm">
                      First name
                      <input
                        required
                        name="first"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(event) => setFirstName(event.target.value)}
                        className={inputClass}
                      />
                    </label>
                    <label className="text-sm">
                      Last name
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
                  <p role="alert" className="text-sm text-[#a13f34]">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? 'Sending your link…' : 'Send me a sign-in link'}
                  {!busy && <Icon name="arrow" size={16} />}
                </Button>
              </form>
              <button
                className="mt-5 min-h-11 w-full text-sm text-[#416449]"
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
