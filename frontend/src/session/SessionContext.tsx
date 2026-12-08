// Session provider that tracks the authenticated user.
//
// On startup it resolves the current session from the backend and exposes the
// user together with login, register, logout and refresh helpers. When the
// backend reports an expired session it clears the local user so the route
// guard can send the visitor back to the sign-in page.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, setUnauthorizedHandler } from '../lib/api'
import type { LoginInput, RegisterInput, User } from '../lib/api'

interface SessionContextValue {
  user: User | null
  loading: boolean
  sessionExpired: boolean
  login: (input: LoginInput) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<User | null>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const userRef = useRef<User | null>(null)

  useEffect(() => {
    userRef.current = user
  }, [user])

  // Drop the session whenever any request reports a 401.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (userRef.current !== null) {
        setSessionExpired(true)
      }
      setUser(null)
    })
    return () => {
      setUnauthorizedHandler(null)
    }
  }, [])

  const refresh = useCallback(async (): Promise<User | null> => {
    const session = await api.getSession()
    setUser(session.user)
    return session.user
  }, [])

  useEffect(() => {
    let active = true
    api
      .getSession()
      .then((session) => {
        if (active) setUser(session.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(
    async (input: LoginInput): Promise<void> => {
      await api.login(input)
      setSessionExpired(false)
      await refresh()
    },
    [refresh],
  )

  const register = useCallback(
    async (input: RegisterInput): Promise<void> => {
      await api.register(input)
      setSessionExpired(false)
      await refresh()
    },
    [refresh],
  )

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout()
    } finally {
      setSessionExpired(false)
      setUser(null)
    }
  }, [])

  const value = useMemo<SessionContextValue>(
    () => ({ user, loading, sessionExpired, login, register, logout, refresh }),
    [user, loading, sessionExpired, login, register, logout, refresh],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

// Access hook for the session context; throws when used outside the provider.
export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (context === null) {
    throw new Error('useSession must be used within a SessionProvider.')
  }
  return context
}
