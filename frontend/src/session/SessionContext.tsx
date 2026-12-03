// Session provider that tracks the authenticated user.
//
// On startup it resolves the current session from the backend and exposes the
// user together with login, register, logout and refresh helpers.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../lib/api'
import type { LoginInput, RegisterInput, User } from '../lib/api'

interface SessionContextValue {
  user: User | null
  loading: boolean
  login: (input: LoginInput) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<User | null>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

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
      await refresh()
    },
    [refresh],
  )

  const register = useCallback(
    async (input: RegisterInput): Promise<void> => {
      await api.register(input)
      await refresh()
    },
    [refresh],
  )

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout()
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo<SessionContextValue>(
    () => ({ user, loading, login, register, logout, refresh }),
    [user, loading, login, register, logout, refresh],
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
