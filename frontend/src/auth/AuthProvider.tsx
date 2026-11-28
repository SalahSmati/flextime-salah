import { useCallback, useMemo, useState } from 'react'
//import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
//import { getCurrentUser, requestSignOut } from '../lib/api'
import type { AuthUser } from '../lib/types'
import { AuthContext } from './auth-context'
import type { AuthStatus, AuthContextValue } from './auth-context'

type State = { status: AuthStatus; user: AuthUser | null }

const TEMP_BYPASS_USER: AuthUser = {
  id: 'id-test',
  name: 'salah smati',
}
//const initialState: State = { status: 'loading', user: null }
const initialState: State = { status: 'authenticated', user: TEMP_BYPASS_USER }


export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initialState)

  const refresh = useCallback(async () => {
  /*  setState((previous) => ({ ...previous, status: 'loading' }))
    try {
      const user = await getCurrentUser()
      setState({ status: user ? 'authenticated' : 'unauthenticated', user })
    } catch {
      setState({ status: 'error', user: null })
    } */

      setState({ status: 'authenticated', user: TEMP_BYPASS_USER })

  }, [])

  const signOut = useCallback(async () => {
   /* await requestSignOut()
    setState({ status: 'unauthenticated', user: null }) */
  }, [])
/*
  useEffect(() => {
    let active = true
    getCurrentUser()
      .then((user) => {
        if (active) setState({ status: user ? 'authenticated' : 'unauthenticated', user })
      })
      .catch(() => {
        if (active) setState({ status: 'error', user: null })
      })
    return () => {
      active = false
    }
  }, [])
*/
  const value = useMemo<AuthContextValue>(
    () => ({ ...state, refresh, signOut }),
    [state, refresh, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
