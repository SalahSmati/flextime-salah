import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { Icon } from '../components/Icon'
import { Button, Logo } from '../components/ui'
import { verifySignInToken } from '../lib/api'

export function VerifyLinkPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [failed, setFailed] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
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
  }, [token, refresh, navigate])

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Logo />
        <div className="mt-10 rounded-xl border border-[#e0e3d7] bg-white p-8 text-center">
          {failed ? (
            <>
              <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#eff2e5]">
                <Icon name="clock" size={25} />
              </div>
              <h1 className="text-2xl font-semibold">That link has had its moment.</h1>
              <p className="mb-6 mt-3 text-sm leading-relaxed text-[#73786b]">
                This sign-in link has expired or has already been used. Let&apos;s get you a fresh
                one.
              </p>
              <Button className="w-full" onClick={() => navigate('/signin', { replace: true })}>
                Request a new link
              </Button>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold">Verifying your link…</h1>
              <p className="mb-6 mt-3 text-sm leading-relaxed text-[#73786b]">
                Getting your calendar ready.
              </p>
              <div
                role="status"
                aria-label="Verifying sign-in link"
                className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#dce4d4] border-t-[#315747]"
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
