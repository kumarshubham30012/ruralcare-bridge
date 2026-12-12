import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  registerRequest,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
} from '../api/authApi'
import { AuthContext, type AuthContextValue } from './authContextState'

export interface AuthProviderProps {
  children: ReactNode
  initialUser?: AuthUser | null
  skipInitialFetch?: boolean
}

export function AuthProvider({
  children,
  initialUser = null,
  skipInitialFetch = false,
}: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(initialUser)
  const [loading, setLoading] = useState(!skipInitialFetch && initialUser === null)

  const refreshUser = useCallback(async () => {
    try {
      const current = await fetchCurrentUser()
      setUser(current)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (skipInitialFetch || initialUser !== null) {
      return
    }

    let cancelled = false
    fetchCurrentUser()
      .then((current) => {
        if (!cancelled) {
          setUser(current)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [initialUser, skipInitialFetch])

  const login = useCallback(async (payload: LoginPayload) => {
    const loggedInUser = await loginRequest(payload)
    setUser(loggedInUser)
    return loggedInUser
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    const registeredUser = await registerRequest(payload)
    setUser(registeredUser)
    return registeredUser
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      skipInitialFetch,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, skipInitialFetch, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
