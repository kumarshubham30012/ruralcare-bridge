export type UserRole = 'patient' | 'health_worker' | 'doctor' | 'admin'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'
export type DoctorVerificationStatus = 'pending' | 'verified' | 'rejected'

export interface AuthUser {
  id: string
  username: string
  role: UserRole
  approvalStatus: ApprovalStatus
  displayName: string
  facilityId: string | null
  // Demo verification, not an official credential check
  doctorVerificationStatus: DoctorVerificationStatus | null
}

export interface LoginPayload {
  username: string
  password: string
}

export interface RegisterPayload {
  username: string
  password: string
  displayName: string
  role: 'patient' | 'health_worker' | 'doctor'
  qualification?: string
  registrationNumber?: string
  registrationCouncil?: string
}

interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
  }
}

async function parseJsonSafe<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'include',
  })

  if (response.status === 401) {
    return null
  }

  if (!response.ok) {
    throw new Error('Unable to verify session')
  }

  const data = await parseJsonSafe<{ user: AuthUser }>(response)
  return data.user
}

export async function loginRequest(payload: LoginPayload): Promise<AuthUser> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  })

  const data = await parseJsonSafe<{ user?: AuthUser } & ApiErrorPayload>(response)
  if (!response.ok || !data.user) {
    throw new Error(data.error?.message ?? 'Sign in failed')
  }

  return data.user
}

export async function registerRequest(payload: RegisterPayload): Promise<AuthUser> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  })

  const data = await parseJsonSafe<{ user?: AuthUser } & ApiErrorPayload>(response)
  if (!response.ok || !data.user) {
    throw new Error(data.error?.message ?? 'Registration failed')
  }

  return data.user
}

export async function logoutRequest(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  })
}
