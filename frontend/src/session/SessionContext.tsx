// Session provider that tracks the authenticated user.
//
// On startup it resolves the current session from the backend and exposes the
// user together with login, register, logout and refresh helpers. When the
// backend reports an expired session it clears the local user so the route
// guard can send the visitor back to the sign-in page.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, isTwoFactorChallenge, setUnauthorizedHandler } from '../lib/api'
import type {
  LoginInput,
  LoginResult,
  RegisterInput,
  RegisterResult,
  User,
  UserAccess,
} from '../lib/api'

interface SessionContextValue {
  user: User | null
  // Effective roles and permissions of the signed-in user; null while unknown.
  access: UserAccess | null
  // True once the access lookup for the current user has settled.
  accessReady: boolean
  loading: boolean
  sessionExpired: boolean
  // Whether the signed-in user holds a permission.
  can: (permission: string) => boolean
  // Starts a sign-in. Resolves to the authenticated user or, when a second
  // factor is required, to the pending challenge the caller must complete.
  login: (input: LoginInput) => Promise<LoginResult>
  register: (input: RegisterInput) => Promise<RegisterResult>
  logout: () => Promise<void>
  refresh: () => Promise<User | null>
  // Adopts a user once a multi-step flow (MFA challenge, passkey sign-in) has
  // established a session on the backend.
  completeAuthentication: (user: User) => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [accessData, setAccessData] = useState<UserAccess | null>(null)
  // The user id the loaded access belongs to; lets the derived values below
  // ignore a stale lookup after the signed-in user has changed.
  const [accessForId, setAccessForId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const userRef = useRef<User | null>(null)

  useEffect(() => {
    userRef.current = user
  }, [user])

  // Load the effective permissions whenever the signed-in user changes.
  useEffect(() => {
    if (user === null) return
    const userId = user.id
    let active = true
    api
      .getAccess()
      .then((result) => {
        if (!active) return
        setAccessData(result.access)
        setAccessForId(userId)
      })
      .catch(() => {
        if (!active) return
        setAccessData(null)
        setAccessForId(userId)
      })
    return () => {
      active = false
    }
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

  const completeAuthentication = useCallback((nextUser: User): void => {
    setSessionExpired(false)
    setUser(nextUser)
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

  const login = useCallback(async (input: LoginInput): Promise<LoginResult> => {
    const result = await api.login(input)
    if (!isTwoFactorChallenge(result)) {
      setSessionExpired(false)
      setUser(result.user)
    }
    return result
  }, [])

  const register = useCallback(async (input: RegisterInput): Promise<RegisterResult> => {
    const result = await api.register(input)
    setSessionExpired(false)
    setUser(result.user)
    return result
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout()
    } finally {
      setSessionExpired(false)
      setUser(null)
    }
  }, [])

  // Access is only valid once it belongs to the current user; until then it is
  // reported as unknown so the admin guard can wait instead of denying access.
  const accessReady = user === null || accessForId === user.id
  const access = user !== null && accessForId === user.id ? accessData : null

  const can = useCallback(
    (permission: string): boolean => access?.permissions.includes(permission) ?? false,
    [access],
  )

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      access,
      accessReady,
      loading,
      sessionExpired,
      can,
      login,
      register,
      logout,
      refresh,
      completeAuthentication,
    }),
    [
      user,
      access,
      accessReady,
      loading,
      sessionExpired,
      can,
      login,
      register,
      logout,
      refresh,
      completeAuthentication,
    ],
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
