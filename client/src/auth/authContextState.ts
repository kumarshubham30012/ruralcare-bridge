import { createContext, useContext } from 'react'
import type { AuthUser, LoginPayload, RegisterPayload, UserRole } from '../api/authApi'

export interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  skipInitialFetch?: boolean
  login: (payload: LoginPayload) => Promise<AuthUser>
  register: (payload: RegisterPayload) => Promise<AuthUser>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'patient':
      return '/patient'
    case 'health_worker':
      return '/worker'
    case 'doctor':
      return '/doctor'
    case 'admin':
      return '/admin'
  }
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
