import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { Icon } from '../components/Icon'
import { Button, Logo } from '../components/ui'
import { verifySignInToken } from '../lib/api'

export function VerifyLinkPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const missingToken = token.length === 0
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [failed, setFailed] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (missingToken || failed || started.current) return
    started.current = true
    void (async () => {
      try {
        await verifySignInToken(token)
        await refresh()
        navigate('/dashboard', { replace: true })
      } catch {
        setFailed(true)
      }
    })()
  }, [token, missingToken, failed, refresh, navigate])

  return (
    <div className="auth-page">
      <div className="auth-card auth-card--center">
        <Logo />
        <div className="auth-card__panel">
          {missingToken || failed ? (
            <>
              <div className="auth-card__icon">
                <Icon name="clock" size={25} />
              </div>
              <h1 className="auth-card__title">Sign-in link is invalid</h1>
              <p className="auth-card__copy">
                {missingToken
                  ? 'This link is missing its sign-in token. Request a new link to continue.'
                  : 'This sign-in link has expired or has already been used.'}
              </p>
              <Button className="button--full" onClick={() => navigate('/signin', { replace: true })}>
                Request a new link
              </Button>
            </>
          ) : (
            <>
              <h1 className="auth-card__title">Verifying your link…</h1>
              <p className="auth-card__copy">Please wait.</p>
              <div
                role="status"
                aria-label="Verifying sign-in link"
                className="spinner"
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
